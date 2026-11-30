package safqa.app.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import safqa.app.dto.AuthResponse;
import safqa.app.dto.RegisterRequest;
import safqa.app.enums.Role;
import safqa.app.model.User;
import safqa.app.model.Wallet;
import safqa.app.repository.UserRepository;
import safqa.app.repository.WalletRepository;
import safqa.app.security.CustomUserDetails;
import safqa.app.security.JwtService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private WalletRepository walletRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @Mock
    private AuthenticationManager authenticationManager;

    @InjectMocks
    private AuthService authService;

    @BeforeEach
    void setUp() {
        lenient().when(passwordEncoder.encode("Passw0rd!")).thenReturn("encoded-password");
        lenient().when(jwtService.generateToken(any(CustomUserDetails.class))).thenReturn("jwt-token");
        lenient().when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            user.setId(42L);
            return user;
        });
    }

    @Test
    @DisplayName("التسجيل Ignore لأي دور يرسله العميل ويجعل الدور USER دائماً")
    void register_IgnoresClientSuppliedRole() {
        RegisterRequest request = RegisterRequest.builder()
                .fullName("مستخدم جديد")
                .email("new@safqa.test")
                .password("Passw0rd!")
                .phoneNumber("0500000000")
                .address("الرياض")
                .role(Role.ADMIN)
                .build();

        AuthResponse response = authService.register(request);

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(userCaptor.capture());
        assertThat(userCaptor.getValue().getRole()).isEqualTo(Role.USER);
        assertThat(response.getRole()).isEqualTo(Role.USER);
        verify(walletRepository).save(any(Wallet.class));
        verify(authenticationManager, never()).authenticate(any());
    }

    @Test
    @DisplayName("حقل الدور في JSON لا يُقرأ من طلب التسجيل القادم من العميل")
    void registerRequest_JsonRoleIsIgnored() throws Exception {
        String json = """
                {
                  "fullName": "مستخدم جديد",
                  "email": "new@safqa.test",
                  "password": "Passw0rd!",
                  "phoneNumber": "0500000000",
                  "address": "الرياض",
                  "role": "ADMIN"
                }
                """;

        RegisterRequest request = new ObjectMapper().readValue(json, RegisterRequest.class);

        assertThat(request.getRole()).isEqualTo(Role.USER);
    }
}
