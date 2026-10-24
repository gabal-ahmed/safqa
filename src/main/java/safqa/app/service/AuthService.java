package safqa.app.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import safqa.app.dto.AuthResponse;
import safqa.app.dto.LoginRequest;
import safqa.app.dto.RegisterRequest;
import safqa.app.enums.Role;
import safqa.app.exception.UserAlreadyExistsException;
import safqa.app.model.User;
import safqa.app.model.Wallet;
import safqa.app.repository.UserRepository;
import safqa.app.repository.WalletRepository;
import safqa.app.security.CustomUserDetails;
import safqa.app.security.JwtService;

import java.math.BigDecimal;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new UserAlreadyExistsException("البريد الإلكتروني مسجل بالفعل: " + request.getEmail());
        }

        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .phoneNumber(request.getPhoneNumber())
                .address(request.getAddress())
                .role(request.getRole() != null ? request.getRole() : Role.USER)
                .build();

        User savedUser = userRepository.save(user);

        // إنشاء محفظة رقمية تلقائياً للمستخدم برصيد ابتدائي 0
        Wallet wallet = Wallet.builder()
                .user(savedUser)
                .availableBalance(BigDecimal.ZERO)
                .heldBalance(BigDecimal.ZERO)
                .build();
        walletRepository.save(wallet);

        log.info("User registered successfully with ID: {} and new wallet created", savedUser.getId());

        String token = jwtService.generateToken(new CustomUserDetails(savedUser));

        return AuthResponse.builder()
                .token(token)
                .userId(savedUser.getId())
                .email(savedUser.getEmail())
                .fullName(savedUser.getFullName())
                .role(savedUser.getRole())
                .build();
    }

    public AuthResponse login(LoginRequest request) {
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.getEmail(), request.getPassword())
        );

        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new BadCredentialsException("بيانات الدخول غير صحيحة"));

        String token = jwtService.generateToken(new CustomUserDetails(user));

        log.info("User logged in successfully with email: {}", user.getEmail());

        return AuthResponse.builder()
                .token(token)
                .userId(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .role(user.getRole())
                .build();
    }
}
