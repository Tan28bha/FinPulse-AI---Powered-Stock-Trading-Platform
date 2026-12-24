package com.trading.notificationservice.service;


import com.trading.notificationservice.dto.NotificationItem;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
@Slf4j
public class NotificationService {

    private static final int MAX_PER_USER = 100;
    private final Map<String, Deque<NotificationItem>> userNotifications = new ConcurrentHashMap<>();

    @KafkaListener(topics="order.executed")
    public void consumeOrderExecuted(
            @Payload Map<String,Object> payload
    ){
        try{
            String userId = payload.get("userId").toString();
            String type = payload.get("type").toString();
            String symbol = payload.get("symbol").toString();
            Object quantity = payload.get("quantity");
            Object price = payload.get("price");
            Object totalAmount = payload.get("totalAmount");

            sendNotification(
                    userId,
                    "ORDER_EXECUTED",
                    type.equals("BUY") ? "ORDER EXECUTED - BUY" : "ORDER EXECUTED - SELL",
                    String.format("%s %s shares of %s at $%s. Total: $%s",
                            type, quantity, symbol, price, totalAmount)
            );
        }
        catch(Exception e){
            log.error("Error: {}",e.getMessage());

        }
    }



    @KafkaListener(topics = "order.failed")
    public void consumeOrderFailed(
            @Payload Map<String,Object> payload
    ){
        try{
            String userId = payload.get("userId").toString();
            String symbol = payload.get("symbol").toString();
            String reason = payload.get("reason").toString();

            sendNotification(
                    userId,
                    "ORDER_FAILED",
                    "ORDER FAILED",
                    String.format("Your order for %s failed. Reason: %s", symbol, reason)
            );
        }
        catch (Exception e){
            log.error("Error: {}",e.getMessage());

        }
    }

    @KafkaListener(topics = "user.registered")
    public void consumeUserRegistered(
            @Payload Map<String,Object> payload
    ){
        try{
            String userId = payload.get("userId").toString();
            String firstName = payload.get("firstName").toString();
            Object walletBalance = payload.get("walletBalance");

            sendNotification(
                    userId,
                    "WELCOME",
                    "Welcome to FinPulse Trading Platform",
                    String.format("Welcome %s! $%s added to your wallet", firstName, walletBalance)
            );
        }
        catch (Exception e){
            log.error("Error: {}",e.getMessage());
        }
    }

    public List<NotificationItem> getNotificationsForUser(String userId) {
        Deque<NotificationItem> deque = userNotifications.get(userId);
        if (deque == null) {
            return List.of();
        }
        return new ArrayList<>(deque);
    }

    public List<NotificationItem> markAllRead(String userId) {
        Deque<NotificationItem> deque = userNotifications.get(userId);
        if (deque == null) {
            return List.of();
        }
        deque.forEach(item -> item.setRead(true));
        return new ArrayList<>(deque);
    }

    private void sendNotification(
            String userId, String category, String title, String message
    ){
        Deque<NotificationItem> deque = userNotifications.computeIfAbsent(
                userId, k -> new ConcurrentLinkedDeque<>()
        );
        deque.addFirst(new NotificationItem(
                UUID.randomUUID().toString(),
                userId,
                category,
                title,
                message,
                false,
                LocalDateTime.now()
        ));
        while (deque.size() > MAX_PER_USER) {
            deque.pollLast();
        }

        log.info("_________________________");
        log.info("NOTIFICATION SENT");
        log.info("TO USER {}",userId);
        log.info("TITLE {}",title);
        log.info("MESSAGE {}",message);
        log.info("_________________________");
    }
}
