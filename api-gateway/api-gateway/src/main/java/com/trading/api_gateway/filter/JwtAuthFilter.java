
package com.trading.api_gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import lombok.extern.slf4j.Slf4j;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilter;
import org.springframework.cloud.gateway.filter.factory.AbstractGatewayFilterFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;

import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;

@Component
@Slf4j
public class JwtAuthFilter extends AbstractGatewayFilterFactory<JwtAuthFilter.Config> {

    private final String secret;

    public JwtAuthFilter(@Value("${jwt.secret}") String secret) {
        super(Config.class);
        this.secret = secret;
    }

    @Override
    public GatewayFilter apply(Config config) {

        return (exchange, chain) -> {

            ServerHttpRequest request = exchange.getRequest();
            String path = request.getPath().toString();

            // Skip JWT validation for public endpoints
            if (isPublicEndpoint(path)) {
                log.debug("Public endpoint, skipping JWT: {}", path);
                return chain.filter(exchange);
            }

            // Get Authorization header
            String authHeader = request.getHeaders()
                    .getFirst(HttpHeaders.AUTHORIZATION);

            // Check whether header is missing
            if (authHeader == null || authHeader.isBlank()) {
                log.warn("Missing Authorization header: {}", path);
                return unauthorizedResponse(exchange,
                        "Authorization header missing");
            }

            // Validate Bearer format
            if (!authHeader.startsWith("Bearer ")) {
                return unauthorizedResponse(exchange,
                        "Invalid Authorization format");
            }

            String token = authHeader.substring(7).trim();

            if (token.isEmpty()) {
                return unauthorizedResponse(exchange,
                        "Empty JWT token");
            }

            try {

                // Extract and validate JWT claims
                Claims claims = extractClaims(token);

                String userId = claims.get("userId", String.class);
                String email = claims.getSubject();

                if (userId == null || userId.isBlank()) {
                    return unauthorizedResponse(exchange,
                            "Invalid token: userId missing");
                }

                log.debug("Authenticated userId: {}, email: {}",
                        userId, email);

                // Forward authenticated user details
                ServerHttpRequest modifiedRequest = request.mutate()
                        .headers(headers -> {
                            headers.set("X-User-Id", userId);
                            if (email != null) {
                                headers.set("X-User-Email", email);
                            }
                        })
                        .build();

                ServerWebExchange modifiedExchange = exchange.mutate()
                        .request(modifiedRequest)
                        .build();

                return chain.filter(modifiedExchange);

            } catch (Exception e) {

                log.warn("Invalid JWT token: {}", e.getMessage());

                return unauthorizedResponse(exchange,
                        "Invalid or expired token");
            }
        };
    }

    // Extract claims and verify JWT signature and expiration
    private Claims extractClaims(String token) {

        return Jwts.parser()
                .verifyWith(getSignInKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    // Generate signing key from Base64 secret
    private SecretKey getSignInKey() {

        byte[] keyBytes = Decoders.BASE64.decode(secret);

        return Keys.hmacShaKeyFor(keyBytes);
    }

    // Return 401 Unauthorized
    private Mono<Void> unauthorizedResponse(
            ServerWebExchange exchange, String message) {

        log.warn("Unauthorized: {}", message);

        exchange.getResponse()
                .setStatusCode(HttpStatus.UNAUTHORIZED);

        return exchange.getResponse().setComplete();
    }

    // Public endpoints
    private boolean isPublicEndpoint(String path) {

        return path.equals("/api/v1/users/register")
                || path.equals("/api/v1/users/login");
    }

    public static class Config {
    }
}
