
package com.trading.orderservice.service;

import com.trading.orderservice.client.MarketDataClient;
import com.trading.orderservice.client.UserServiceClient;
import com.trading.orderservice.dto.OrderRequest;
import com.trading.orderservice.entity.OrderStatus;
import com.trading.orderservice.entity.OrderType;
import com.trading.orderservice.entity.order;
import com.trading.orderservice.repository.OrderRepository;
import jakarta.persistence.criteria.Order;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Slf4j
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final MarketDataClient marketDataClient;
    private final UserServiceClient userServiceClient;
    private final KafkaTemplate<String, Object> kafkaTemplate;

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

        // Calculate total amount
        BigDecimal totalAmount =
                currentPrice.multiply(
                        BigDecimal.valueOf(request.getQuantity())
                );

        // Create order
        order newOrder = new order();

        newOrder.setUserId(request.getUserId());
        newOrder.setSymbol(request.getSymbol());
        newOrder.setPrice(currentPrice);
        newOrder.setQuantity(request.getQuantity());
        newOrder.setType(request.getType());
        newOrder.setTotalAmount(totalAmount);
        newOrder.setStatus(OrderStatus.PENDING);

        order savedOrder = orderRepository.save(newOrder);

        log.info("Order Created: {}", savedOrder.getId());

        try {

            // Execute BUY or SELL
            if (request.getType() == OrderType.BUY) {

                userServiceClient.deductFunds(
                        request.getUserId(),
                        totalAmount
                );

            } else {

                userServiceClient.creditFunds(
                        request.getUserId(),
                        totalAmount
                );
            }

            // Update order status
            savedOrder.setStatus(OrderStatus.EXECUTED);
            savedOrder.setExecutedAt(LocalDateTime.now());

            orderRepository.save(savedOrder);

            log.info("Order Executed: {} {} x {} at {}",
                    request.getType(),
                    request.getQuantity(),
                    request.getSymbol(),
                    currentPrice);

            // Publish executed event
            publishOrderEvent(
                    ORDER_EXECUTED_TOPIC,
                    savedOrder,
                    null
            );

        } catch (Exception e) {

            savedOrder.setStatus(OrderStatus.FAILED);
            savedOrder.setFailureReason(e.getMessage());

            orderRepository.save(savedOrder);

            log.error("Order Failed: {} reason: {}",
                    savedOrder.getId(),
                    e.getMessage());

            // Publish failed event
            publishOrderEvent(
                    ORDER_FAILED_TOPIC,
                    savedOrder,
                    e.getMessage()
            );
        }

        return savedOrder;
    }

    public Order getOrder(String orderId){
        return orderRepository.findById(orderId).orElseThrow(()-> new RuntimeException(
                "Order not found" + orderId
        ));
    }

    public List<Order> getUserOrders(String userId){
        return orderRepository.findByUserIdOrderByCreatedAtDesc(userId);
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
