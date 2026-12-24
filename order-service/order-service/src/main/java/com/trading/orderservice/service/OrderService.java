package com.trading.orderservice.service;

import com.trading.orderservice.client.AiServiceClient;
import com.trading.orderservice.client.MarketDataClient;
import com.trading.orderservice.client.UserServiceClient;
import com.trading.orderservice.dto.OrderRequest;
import com.trading.orderservice.entity.OrderStatus;
import com.trading.orderservice.entity.OrderType;
import com.trading.orderservice.entity.order;
import com.trading.orderservice.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final MarketDataClient marketDataClient;
    private final UserServiceClient userServiceClient;
    private final AiServiceClient aiServiceClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    private static final String ORDER_CREATED_TOPIC = "order.created";
    private static final String ORDER_EXECUTED_TOPIC = "order.executed";
    private static final String ORDER_FAILED_TOPIC = "order.failed";

    public order placeOrder(OrderRequest request) {

        log.info("Placing {} order: {} x {} for user: {}",
                request.getType(),
                request.getQuantity(),
                request.getSymbol(),
                request.getUserId());

        // Fetch current stock price
        Map<String, Object> priceData =
                marketDataClient.getStockPrice(request.getSymbol());

        BigDecimal currentPrice =
                new BigDecimal(priceData.get("price").toString());
        BigDecimal openPrice = priceData.get("open") != null
                ? new BigDecimal(priceData.get("open").toString())
                : currentPrice;

        // Calculate total amount
        BigDecimal totalAmount =
                currentPrice.multiply(
                        BigDecimal.valueOf(request.getQuantity())
                );

        // Create order in PENDING state
        order newOrder = new order();
        newOrder.setUserId(request.getUserId());
        newOrder.setSymbol(request.getSymbol());
        newOrder.setPrice(currentPrice);
        newOrder.setQuantity(request.getQuantity());
        newOrder.setType(request.getType());
        newOrder.setTotalAmount(totalAmount);
        newOrder.setStatus(OrderStatus.PENDING);

        order savedOrder = orderRepository.save(newOrder);
        String eventId = "order-created-" + savedOrder.getId();

        log.info("Order Created: {} (eventId={})", savedOrder.getId(), eventId);

        // Publish order.created event for async Kafka consumers (including ai-service)
        publishOrderCreatedEvent(eventId, savedOrder, openPrice);

        // Request advisory AI risk assessment; Order Service owns the final decision
        Map<String, Object> assessment = requestRiskAssessment(eventId, savedOrder, openPrice);
        if (assessment != null) {
            applyRiskAssessment(savedOrder, assessment);
            orderRepository.save(savedOrder);

            if ("FLAG_FOR_REVIEW".equalsIgnoreCase(savedOrder.getRiskAction())
                    || "HIGH".equalsIgnoreCase(savedOrder.getRiskLevel())) {
                savedOrder.setStatus(OrderStatus.FLAGGED_FOR_REVIEW);
                savedOrder.setFailureReason("Flagged by AI Risk Engine for manual review");
                orderRepository.save(savedOrder);
                log.warn("Order {} held in FLAGGED_FOR_REVIEW (riskScore={}, flags={})",
                        savedOrder.getId(), savedOrder.getRiskScore(), savedOrder.getRiskFlags());
                return savedOrder;
            }
        }

        return executeSettlement(savedOrder);
    }

    public order approveFlaggedOrder(String orderId, String userId) {
        order existingOrder = getOrder(orderId);
        if (!existingOrder.getUserId().equals(userId)) {
            throw new RuntimeException("Forbidden: order does not belong to user");
        }
        if (existingOrder.getStatus() != OrderStatus.FLAGGED_FOR_REVIEW) {
            throw new RuntimeException("Order is not flagged for review");
        }
        existingOrder.setFailureReason(null);
        existingOrder.setRiskAction("APPROVED_BY_REVIEW");
        return executeSettlement(existingOrder);
    }

    public order rejectFlaggedOrder(String orderId, String userId) {
        order existingOrder = getOrder(orderId);
        if (!existingOrder.getUserId().equals(userId)) {
            throw new RuntimeException("Forbidden: order does not belong to user");
        }
        if (existingOrder.getStatus() != OrderStatus.FLAGGED_FOR_REVIEW) {
            throw new RuntimeException("Order is not flagged for review");
        }
        existingOrder.setStatus(OrderStatus.REJECTED);
        existingOrder.setRiskAction("REJECTED_BY_REVIEW");
        existingOrder.setFailureReason("Rejected during risk review");
        orderRepository.save(existingOrder);
        publishOrderEvent(ORDER_FAILED_TOPIC, existingOrder, existingOrder.getFailureReason());
        return existingOrder;
    }

    @KafkaListener(topics = "order.risk.assessed")
    public void consumeRiskAssessment(@Payload Map<String, Object> payload) {
        try {
            Object orderIdObj = payload.get("orderId");
            if (orderIdObj == null) {
                return;
            }
            orderRepository.findById(orderIdObj.toString()).ifPresent(existingOrder -> {
                if (existingOrder.getRiskScore() == null) {
                    applyRiskAssessment(existingOrder, payload);
                    if (existingOrder.getStatus() == OrderStatus.PENDING
                            && ("FLAG_FOR_REVIEW".equalsIgnoreCase(existingOrder.getRiskAction())
                            || "HIGH".equalsIgnoreCase(existingOrder.getRiskLevel()))) {
                        existingOrder.setStatus(OrderStatus.FLAGGED_FOR_REVIEW);
                        existingOrder.setFailureReason("Flagged by AI Risk Engine for manual review");
                    }
                    orderRepository.save(existingOrder);
                    log.info("Synced async risk assessment for order {} (level={})",
                            existingOrder.getId(), existingOrder.getRiskLevel());
                }
            });
        } catch (Exception e) {
            log.warn("Error consuming order.risk.assessed event: {}", e.getMessage());
        }
    }

    private order executeSettlement(order targetOrder) {
        try {
            if (targetOrder.getType() == OrderType.BUY) {
                userServiceClient.deductFunds(
                        targetOrder.getUserId(),
                        targetOrder.getTotalAmount()
                );
            } else {
                userServiceClient.creditFunds(
                        targetOrder.getUserId(),
                        targetOrder.getTotalAmount()
                );
            }

            targetOrder.setStatus(OrderStatus.EXECUTED);
            targetOrder.setExecutedAt(LocalDateTime.now());
            orderRepository.save(targetOrder);

            log.info("Order Executed: {} {} x {} at {}",
                    targetOrder.getType(),
                    targetOrder.getQuantity(),
                    targetOrder.getSymbol(),
                    targetOrder.getPrice());

            publishOrderEvent(ORDER_EXECUTED_TOPIC, targetOrder, null);
        } catch (Exception e) {
            targetOrder.setStatus(OrderStatus.FAILED);
            targetOrder.setFailureReason(e.getMessage());
            orderRepository.save(targetOrder);

            log.error("Order Failed: {} reason: {}", targetOrder.getId(), e.getMessage());
            publishOrderEvent(ORDER_FAILED_TOPIC, targetOrder, e.getMessage());
        }
        return targetOrder;
    }

    private Map<String, Object> requestRiskAssessment(String eventId, order savedOrder, BigDecimal openPrice) {
        try {
            Map<String, Object> req = new HashMap<>();
            req.put("eventId", eventId);
            req.put("orderId", savedOrder.getId());
            req.put("userId", savedOrder.getUserId());
            req.put("symbol", savedOrder.getSymbol());
            req.put("type", savedOrder.getType().name());
            req.put("quantity", savedOrder.getQuantity());
            req.put("price", savedOrder.getPrice());
            req.put("referencePrice", openPrice);
            return aiServiceClient.assessOrder(req);
        } catch (Exception e) {
            log.warn("AI Risk Service unavailable for order {}: {}", savedOrder.getId(), e.getMessage());
            savedOrder.setRiskLevel("UNAVAILABLE");
            savedOrder.setRiskAction("ALLOW");
            savedOrder.setRiskSummary("AI Risk Service unavailable; order proceeded under default policy.");
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private void applyRiskAssessment(order targetOrder, Map<String, Object> assessment) {
        if (assessment.get("riskScore") instanceof Number n) {
            targetOrder.setRiskScore(n.doubleValue());
        }
        if (assessment.get("riskLevel") != null) {
            targetOrder.setRiskLevel(assessment.get("riskLevel").toString());
        }
        if (assessment.get("action") != null) {
            targetOrder.setRiskAction(assessment.get("action").toString());
        }
        if (assessment.get("flags") instanceof List<?> flags) {
            targetOrder.setRiskFlags(
                    flags.stream().map(Object::toString).collect(Collectors.joining(","))
            );
        }
        if (assessment.get("reasons") instanceof List<?> reasons && !reasons.isEmpty()) {
            targetOrder.setRiskSummary(
                    reasons.stream().map(Object::toString).collect(Collectors.joining(" "))
            );
        }
    }

    public order getOrder(String orderId){
        return orderRepository.findById(orderId).orElseThrow(()-> new RuntimeException(
                "Order not found" + orderId
        ));
    }

    public List<order> getUserOrders(String userId){
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    private void publishOrderCreatedEvent(String eventId, order savedOrder, BigDecimal referencePrice) {
        try {
            Map<String, Object> event = new HashMap<>();
            event.put("eventId", eventId);
            event.put("orderId", savedOrder.getId());
            event.put("userId", savedOrder.getUserId());
            event.put("symbol", savedOrder.getSymbol());
            event.put("type", savedOrder.getType().name());
            event.put("quantity", savedOrder.getQuantity());
            event.put("price", savedOrder.getPrice());
            event.put("totalAmount", savedOrder.getTotalAmount());
            event.put("status", savedOrder.getStatus().name());
            event.put("referencePrice", referencePrice);
            event.put("createdAt", LocalDateTime.now().toString());
            kafkaTemplate.send(ORDER_CREATED_TOPIC, savedOrder.getId(), event);
            log.info("Order created event published to topic: {}", ORDER_CREATED_TOPIC);
        } catch (Exception e) {
            log.warn("Could not publish order.created event for {}: {}", savedOrder.getId(), e.getMessage());
        }
    }

    private void publishOrderEvent(
            String topic,
            order savedOrder,
            String reason) {

        Map<String, Object> orderEvent = new HashMap<>();

        orderEvent.put("orderId", savedOrder.getId());
        orderEvent.put("userId", savedOrder.getUserId());
        orderEvent.put("symbol", savedOrder.getSymbol());
        orderEvent.put("type", savedOrder.getType().name());
        orderEvent.put("quantity", savedOrder.getQuantity());
        orderEvent.put("price", savedOrder.getPrice());
        orderEvent.put("totalAmount", savedOrder.getTotalAmount());
        orderEvent.put("status", savedOrder.getStatus().name());

        if (reason != null) {
            orderEvent.put("reason", reason);
        }

        kafkaTemplate.send(
                topic,
                savedOrder.getId().toString(),
                orderEvent
        );

        log.info("Order event published to topic: {}", topic);
    }
}
