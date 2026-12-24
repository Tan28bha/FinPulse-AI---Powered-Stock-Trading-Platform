package com.trading.notificationservice.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class NotificationItem {
    private String id;
    private String userId;
    private String category;
    private String title;
    private String message;
    private boolean read;
    private LocalDateTime createdAt;
}
