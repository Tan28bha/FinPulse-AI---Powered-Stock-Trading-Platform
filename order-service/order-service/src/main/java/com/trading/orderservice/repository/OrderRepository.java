package com.trading.orderservice.repository;

import jakarta.persistence.criteria.Order;

import java.util.List;

public interface OrderRepository {

    List<Order> findByUserIdOrderByCreatedAtDesc(String userId);
}
