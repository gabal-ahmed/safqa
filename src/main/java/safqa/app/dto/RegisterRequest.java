package safqa.app.dto;


import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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
public class RegisterRequest {
    @NotBlank(message = "الاسم الكامل مطلوب")
    @Size(min = 3, max = 50, message = "الاسم يجب أن يكون بين 3 و 50 حرفاً")
    private String fullName;
    @NotBlank(message = "البريد الإلكتروني مطلوب")
    @Email(message = "صيغة البريد الإلكتروني غير صحيحة")
    private String email;
    @NotBlank(message = "كلمة المرور مطلوبة")
    @Size(min = 6, message = "كلمة المرور يجب ألا تقل عن 6 أحرف")
    private String password;
    @NotBlank(message = "رقم الهاتف مطلوب")
    @Size(min = 10, max = 15, message = "رقم الهاتف غير صحيح")
    private String phoneNumber;
    private String address;
    @Builder.Default
    @JsonIgnore
    private Role role = Role.USER; // never accepted from clients; always forced to USER
}
