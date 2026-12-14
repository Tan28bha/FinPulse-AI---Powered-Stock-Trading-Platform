
package com.trading.userservice.service;

import com.trading.userservice.dto.AuthResponse;
import com.trading.userservice.dto.LoginRequest;
import com.trading.userservice.dto.RegisterRequest;
import com.trading.userservice.dto.UserResponse;
import com.trading.userservice.entity.User;
import com.trading.userservice.repository.UserRepository;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import javax.crypto.SecretKey;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

@Service
@Slf4j
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final KafkaTemplate<String, Object> kafkaTemplate;

    private static final String USER_REGISTERED_TOPIC = "user.registered";

    @Value("${jwt.secret}")
    private String secret;

    @Value("${jwt.expiration}")
    private long jwtExpiration;

    @Value("${jwt.refresh-expiration}")
    private long refreshExpiration;


    // Register a new trader
    public AuthResponse register(RegisterRequest request) {

        log.info("Registering user: {}", request.getEmail());

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new RuntimeException(
                    "Email already registered: " + request.getEmail()
            );
        }

        User user = new User();

        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());
        user.setEmail(request.getEmail());
        user.setPassword(passwordEncoder.encode(request.getPassword()));

        user.setWalletBalance(
                request.getWalletBalance() != null
                        ? request.getWalletBalance()
                        : BigDecimal.valueOf(10000)
        );

        User savedUser = userRepository.save(user);

        log.info("User registered: {}", savedUser.getId());

        // Publish user.registered event
        Map<String, Object> userRegisteredEvent = new HashMap<>();

        userRegisteredEvent.put("userId", savedUser.getId());
        userRegisteredEvent.put("email", savedUser.getEmail());
        userRegisteredEvent.put("firstName", savedUser.getFirstName());
        userRegisteredEvent.put("lastName", savedUser.getLastName());
        userRegisteredEvent.put("walletBalance", savedUser.getWalletBalance());

        kafkaTemplate.send(
                USER_REGISTERED_TOPIC,
                savedUser.getId(),
                userRegisteredEvent
        );

        String token = generateAccessToken(
                savedUser.getId(),
                savedUser.getEmail()
        );

        String refreshToken = generateRefreshToken(
                savedUser.getId()
        );

        return buildAuthResponse(savedUser, token, refreshToken);
    }


    // Login
    public AuthResponse login(LoginRequest request) {

        log.info("Login attempt: {}", request.getEmail());

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new RuntimeException(
                        "User not found: " + request.getEmail()
                ));

        // Verify password
        if (!passwordEncoder.matches(
                request.getPassword(),
                user.getPassword()
        )) {
            throw new RuntimeException("Invalid credentials");
        }

        log.info("Login successful: {}", user.getId());

        String token = generateAccessToken(
                user.getId(),
                user.getEmail()
        );

        String refreshToken = generateRefreshToken(
                user.getId()
        );

        return buildAuthResponse(user, token, refreshToken);
    }


    // Get user by ID (internal service communication)
    public UserResponse getUserById(String userId) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException(
                        "User not found: " + userId
                ));

        return mapToResponse(user);
    }


    // Add funds
    public UserResponse addFunds(String userId, BigDecimal amount) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException(
                        "User not found: " + userId
                ));

        user.setWalletBalance(user.getWalletBalance().add(amount));

        User savedUser = userRepository.save(user);

        log.info("Funds added: {} to user: {}", amount, userId);

        return mapToResponse(savedUser);
    }


    // Deduct funds
    public UserResponse deductFunds(String userId, BigDecimal amount) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException(
                        "User not found: " + userId
                ));

        if (user.getWalletBalance().compareTo(amount) < 0) {
            throw new RuntimeException("Insufficient wallet balance");
        }

        user.setWalletBalance(
                user.getWalletBalance().subtract(amount)
        );

        User savedUser = userRepository.save(user);

        log.info("Funds deducted: {} from user: {}", amount, userId);

        return mapToResponse(savedUser);
    }


    // Credit funds
    public UserResponse creditFunds(String userId, BigDecimal amount) {

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException(
                        "User not found: " + userId
                ));

        user.setWalletBalance(user.getWalletBalance().add(amount));

        User savedUser = userRepository.save(user);

        log.info("Funds credited: {} to user: {}", amount, userId);

        return mapToResponse(savedUser);
    }


    // Generate access token
    private String generateAccessToken(String userId, String email) {

        return Jwts.builder()
                .claim("userId", userId)
                .claim("tokenType", "ACCESS")
                .subject(email)
                .issuedAt(new Date())
                .expiration(new Date(
                        System.currentTimeMillis() + jwtExpiration
                ))
                .signWith(getSignInKey(), Jwts.SIG.HS256)
                .compact();
    }


    // Generate refresh token
    private String generateRefreshToken(String userId) {

        return Jwts.builder()
                .claim("userId", userId)
                .claim("tokenType", "REFRESH")
                .subject(userId)
                .issuedAt(new Date())
                .expiration(new Date(
                        System.currentTimeMillis() + refreshExpiration
                ))
                .signWith(getSignInKey(), Jwts.SIG.HS256)
                .compact();
    }


    // Generate signing key
    private SecretKey getSignInKey() {

        byte[] keyBytes = Decoders.BASE64.decode(secret);

        return Keys.hmacShaKeyFor(keyBytes);
    }


    // Build authentication response
    private AuthResponse buildAuthResponse(
            User user,
            String token,
            String refreshToken
    ) {

        AuthResponse response = new AuthResponse();

        response.setAccessToken(token);
        response.setUserid(user.getId());
        response.setEmail(user.getEmail());
        response.setFirstName(user.getFirstName());
        response.setLastName(user.getLastName());
        response.setWalletBalance(user.getWalletBalance());
        response.setRefreshToken(refreshToken);

        return response;
    }


    // Map User entity to UserResponse DTO
    private UserResponse mapToResponse(User user) {

        UserResponse response = new UserResponse();

        response.setId(user.getId());
        response.setEmail(user.getEmail());
        response.setFirstName(user.getFirstName());
        response.setLastName(user.getLastName());
        response.setWalletBalance(user.getWalletBalance());
        response.setStatus(user.getStatus());
        response.setCreatedAt(user.getCreatedAt());

        return response;
    }
}
