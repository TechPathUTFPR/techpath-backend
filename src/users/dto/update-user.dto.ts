/** Corpo do PATCH /users/me. Todos os campos são opcionais. */
export class UpdateUserDto {
  name?: string;
  email?: string;
  /** Nova senha. Exige `currentPassword`. */
  password?: string;
  currentPassword?: string;
}
