
package com.trading.marketdataservice.config;

import com.trading.marketdataservice.entity.Stock;
import com.trading.marketdataservice.repository.StockRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
@Order(1)
public class DataInitializer implements CommandLineRunner {

    private final StockRepository stockRepository;

    @Override
    public void run(String... args) {

        log.info("Checking default stock data...");

        if (stockRepository.count() == 0) {

            List<Stock> defaultStocks = List.of(

                    new Stock(
                            "AAPL",
                            "Apple Inc.",
                            new BigDecimal("185.50"),
                            "NASDAQ",
                            "USD",
                            true
                    ),

                    new Stock(
                            "GOOGL",
                            "Alphabet Inc.",
                            new BigDecimal("172.25"),
                            "NASDAQ",
                            "USD",
                            true
                    ),

                    new Stock(
                            "MSFT",
                            "Microsoft Corp.",
                            new BigDecimal("415.80"),
                            "NASDAQ",
                            "USD",
                            true
                    ),

                    new Stock(
                            "AMZN",
                            "Amazon.com Inc.",
                            new BigDecimal("198.40"),
                            "NASDAQ",
                            "USD",
                            true
                    ),

                    new Stock(
                            "TSLA",
                            "Tesla Inc.",
                            new BigDecimal("248.90"),
                            "NASDAQ",
                            "USD",
                            true
                    )
            );

            stockRepository.saveAll(defaultStocks);

            log.info(
                    "Seeded {} default stocks",
                    defaultStocks.size()
            );

        } else {

            log.info(
                    "Stock data already exists. Skipping initialization."
            );
        }
    }
}
