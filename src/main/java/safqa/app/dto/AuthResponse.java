package safqa.app.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import safqa.app.enums.Role;
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuthResponse {
     private String token;
    private Long userId;
    private String email;
    private String fullName;
    private Role role;
}
