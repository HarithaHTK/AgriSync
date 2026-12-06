import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class LoginState {
  const LoginState({this.busy = false, this.failure});

  final bool busy;

  /// Why the last attempt failed. Cleared when the next one starts.
  final AppFailure? failure;
}

final loginControllerProvider =
    NotifierProvider.autoDispose<LoginController, LoginState>(
      LoginController.new,
    );

class LoginController extends Notifier<LoginState> {
  @override
  LoginState build() => const LoginState();

  /// On success the session changes and the router leaves the sign-in screen.
  Future<void> submit({required String email, required String password}) async {
    if (state.busy) return;
    state = const LoginState(busy: true);
    try {
      await ref
          .read(sessionProvider.notifier)
          .signIn(email: email.trim(), password: password);
      if (ref.mounted) state = const LoginState();
    } on AppFailure catch (failure) {
      if (ref.mounted) state = LoginState(failure: failure);
    }
  }
}
