package com.trading.orderservice.controller;

import com.trading.orderservice.dto.OrderRequest;
import com.trading.orderservice.entity.order;
import com.trading.orderservice.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/orders")
@Slf4j
@RequiredArgsConstructor
public class OrderController {
    private final OrderService orderService;



    @PostMapping
    public ResponseEntity<order> placeOrder(@RequestHeader("X-User-Id") String userId, @Valid @RequestBody OrderRequest request) {

        request.setUserId(userId);
        return ResponseEntity.status(HttpStatus.CREATED).body(orderService.placeOrder(request));

    }

    @GetMapping("/{orderId}")
    public ResponseEntity<order> getOrder(
        @PathVariable String orderId,
                @RequestHeader("X-User-Id") String userId){
        order existingOrder = orderService.getOrder(orderId);

        if(!existingOrder.getUserId().equals(userId)){
            return ResponseEntity.status(403).build();
        }
        return ResponseEntity.ok(existingOrder);

    }

    @GetMapping("/my-orders")
    public ResponseEntity<List<order>> getMyOrder(@RequestHeader("X-User-Id") String userId){
        return ResponseEntity.ok(
                orderService.getUserOrders(userId)
        );
    }

    @PostMapping("/{orderId}/approve")
    public ResponseEntity<order> approveOrder(
            @PathVariable String orderId,
            @RequestHeader("X-User-Id") String userId) {
        return ResponseEntity.ok(orderService.approveFlaggedOrder(orderId, userId));
    }

    @PostMapping("/{orderId}/reject")
    public ResponseEntity<order> rejectOrder(
            @PathVariable String orderId,
            @RequestHeader("X-User-Id") String userId) {
        return ResponseEntity.ok(orderService.rejectFlaggedOrder(orderId, userId));
    }
}
