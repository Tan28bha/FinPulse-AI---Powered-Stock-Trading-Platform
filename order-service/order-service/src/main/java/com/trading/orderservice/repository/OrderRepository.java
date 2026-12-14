package com.trading.orderservice.repository;

import com.trading.orderservice.entity.order;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OrderRepository extends JpaRepository<order, String> {

    List<order> findByUserIdOrderByCreatedAtDesc(String userId);
}
