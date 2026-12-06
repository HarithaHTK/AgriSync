import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepository(ref.watch(apiProvider)),
);

class AuthRepository {
  AuthRepository(this._api);

  final AgriSyncApi _api;

  /// Asks for a bearer token, not the portal's cookie.
  Future<AuthResponse> signIn({
    required String email,
    required String password,
  }) => apiCall(
    () => _api.auth.postAuthLogin(
      body: LoginRequest(
        email: email,
        password: password,
        client: ClientType.mobile,
      ),
    ),
  );

  Future<AuthResponse> register({
    required String firstName,
    required String lastName,
    required String email,
    required String password,
    required String confirmPassword,
    required AccountType accountType,
  }) => apiCall(
    () => _api.auth.postAuthRegister(
      body: RegisterRequest(
        firstName: firstName,
        lastName: lastName,
        email: email,
        password: password,
        confirmPassword: confirmPassword,
        accountType: accountType,
        client: ClientType.mobile,
      ),
    ),
  );

  Future<User> me() => apiCall(() async => (await _api.auth.getAuthMe()).user);

  Future<void> signOut() => apiCall(_api.auth.postAuthLogout);
}
