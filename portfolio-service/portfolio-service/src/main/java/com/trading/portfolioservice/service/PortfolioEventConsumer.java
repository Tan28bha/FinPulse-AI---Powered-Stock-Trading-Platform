
package com.trading.portfolioservice.service;

import com.trading.portfolioservice.entity.Holding;
import com.trading.portfolioservice.repository.HoldingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Map;

@Service
@Slf4j
@RequiredArgsConstructor
public class PortfolioEventConsumer {

    private final HoldingRepository holdingRepository;

    @KafkaListener(topics = "order.executed")
    public void consumeOrderExecuted(@Payload Map<String, Object> payload) {
        try {
            String userId = payload.get("userId").toString();
            String symbol = payload.get("symbol").toString();
            String type = payload.get("type").toString();

            int quantity = Integer.parseInt(
                    payload.get("quantity").toString()
            );

            BigDecimal price = new BigDecimal(
                    payload.get("price").toString()
            );

            log.info("Updating portfolio - user: {} {} x {} at {}",
                    userId, symbol, quantity, price);

            if ("BUY".equalsIgnoreCase(type)) {
                addHolding(userId, symbol, quantity, price);
            } else if ("SELL".equalsIgnoreCase(type)) {
                removeHolding(userId, symbol, quantity);
            } else {
                log.warn("Unknown order type: {}", type);
            }

        } catch (Exception e) {
            log.error("Error updating portfolio: {}", e.getMessage());
        }
    }

    private void addHolding(
            String userId,
            String symbol,
            int quantity,
            BigDecimal price
    ) {

        Holding holding = holdingRepository
                .findByUserIdAndSymbol(userId, symbol)
                .orElse(null);

        if (holding == null) {
            holding = new Holding();
            holding.setUserId(userId);
            holding.setSymbol(symbol);
            holding.setCompanyName(symbol);
            holding.setQuantity(quantity);
            holding.setAverageBuyPrice(price);
            holding.setTotalInvested(price.multiply(BigDecimal.valueOf(quantity)));

        } else {
//            already holding this stock -> update average price
            int newQuantity = holding.getQuantity() + quantity;
            BigDecimal newInvested = holding.getTotalInvested().add(price.multiply(BigDecimal.valueOf(quantity)));
            BigDecimal newAvgPrice = newInvested.divide(BigDecimal.valueOf(quantity), 2, RoundingMode.HALF_UP);
            holding.setQuantity(newQuantity);
            holding.setTotalInvested(newInvested);
            holding.setAverageBuyPrice(newAvgPrice);
        }

        holdingRepository.save(holding);
        log.info("Holding updated: {} {} shares of {}", userId, holding.getQuantity(), symbol);
    }

    private void removeHolding(
            String userId,
            String symbol,
            int quantity
    ) {

        Holding holding = holdingRepository
                .findByUserIdAndSymbol(userId, symbol)
                .orElseThrow(() -> new RuntimeException("Holding not found" + symbol));

        if (holding == null) {
            log.warn("Holding not found for user: {}, symbol: {}",
                    userId, symbol);
            return;
        }

        if (quantity > holding.getQuantity()) {
            log.warn("Insufficient holdings to sell: {}", symbol);
            return;
        }

        int remainingQuantity = holding.getQuantity() - quantity;

        if (remainingQuantity == 0) {
            holdingRepository.delete(holding);
            log.info("Holding removed: {} sold all {} shares",userId, symbol);
        } else {
            BigDecimal newInvested = holding.getAverageBuyPrice().multiply(BigDecimal.valueOf(remainingQuantity));

            holding.setQuantity(remainingQuantity);
            holding.setTotalInvested(newInvested);

            holdingRepository.save(holding);
            log.info("Holding reduced: {} now has {} shared of {}",userId, remainingQuantity,symbol);
        }

        log.info("Holding updated after SELL: {} - Remaining: {}",
                symbol, remainingQuantity);
    }
}
