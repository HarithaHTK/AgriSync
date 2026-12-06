import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_store.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Who is signed in: the user, or null when nobody is.
///
/// Loading while the app checks a saved token. In error only when the check
/// failed and there is no saved user to fall back on.
final sessionProvider = AsyncNotifierProvider<SessionController, User?>(
  SessionController.new,
);

class SessionController extends AsyncNotifier<User?> {
  SessionStore get _store => ref.read(sessionStoreProvider);
  AuthRepository get _repository => ref.read(authRepositoryProvider);

  @override
  Future<User?> build() async {
    if (await _store.token() == null) return null;
    final saved = await _store.user();
    try {
      final user = await _repository.me();
      await _store.saveUser(user);
      return user;
    } on AppFailure catch (failure) {
      if (failure.kind == FailureKind.signedOut) {
        await _store.clear();
        return null;
      }
      // No connection, or a server fault, is not a sign-out. Carry on with
      // what we knew; the next request finds out if the session ended.
      if (saved != null) return saved;
      rethrow;
    }
  }

  /// Throws an [AppFailure] when the details are wrong or there is no
  /// connection. A wrong password is not a "signed out" event: the screen
  /// shows the server's message.
  Future<void> signIn({
    required String email,
    required String password,
  }) async =>
      _start(await _repository.signIn(email: email, password: password));

  /// Creates an account and signs in. Throws an [AppFailure] when the server
  /// refuses it.
  Future<void> register({
    required String firstName,
    required String lastName,
    required String email,
    required String password,
    required String confirmPassword,
    required AccountType accountType,
  }) async => _start(
    await _repository.register(
      firstName: firstName,
      lastName: lastName,
      email: email,
      password: password,
      confirmPassword: confirmPassword,
      accountType: accountType,
    ),
  );

  Future<void> _start(AuthResponse response) async {
    final token = response.token;
    if (token == null) throw const AppFailure(FailureKind.server);
    await _store.save(token: token, user: response.user);
    state = AsyncData(response.user);
  }

  /// Replaces the signed-in user after they edit their profile.
  Future<void> updateUser(User user) async {
    await _store.saveUser(user);
    state = AsyncData(user);
  }

  /// Ends the session on the server if it can be reached, and always on this
  /// phone.
  Future<void> signOut() async {
    try {
      await _repository.signOut();
    } on AppFailure {
      // The token stays valid on the server until it expires, but the person
      // asked to leave, and they must be able to without a connection.
    }
    await _store.clear();
    state = const AsyncData(null);
  }

  /// The server refused [token]. Ignored if the person has signed in again
  /// since, or the app is still checking the saved token (that check handles
  /// its own 401).
  Future<void> expire(String token) async {
    if (!await _store.clearIfToken(token)) return;
    if (state.isLoading) return;
    state = const AsyncData(null);
  }
}
