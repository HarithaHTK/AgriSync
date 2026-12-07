import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// What the form can't be sent without. Everything else is checked by the
/// server, which says what is wrong.
enum RegisterMissing { accountType, agreement }

class RegisterState {
  const RegisterState({
    this.busy = false,
    this.failure,
    this.missing = const {},
  });

  final bool busy;

  /// Why the server refused the last attempt.
  final AppFailure? failure;

  final Set<RegisterMissing> missing;
}

final registerControllerProvider =
    NotifierProvider.autoDispose<RegisterController, RegisterState>(
      RegisterController.new,
    );

class RegisterController extends Notifier<RegisterState> {
  @override
  RegisterState build() => const RegisterState();

  /// On success the session changes and the router leaves the screen.
  Future<void> submit({
    required String firstName,
    required String lastName,
    required String email,
    required String password,
    required String confirmPassword,
    required AccountType? accountType,
    required bool agreed,
  }) async {
    if (state.busy) return;
    if (accountType == null || !agreed) {
      state = RegisterState(
        missing: {
          if (accountType == null) RegisterMissing.accountType,
          if (!agreed) RegisterMissing.agreement,
        },
      );
      return;
    }
    state = const RegisterState(busy: true);
    try {
      await ref
          .read(sessionProvider.notifier)
          .register(
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            password: password,
            confirmPassword: confirmPassword,
            accountType: accountType,
          );
      if (ref.mounted) state = const RegisterState();
    } on AppFailure catch (failure) {
      if (ref.mounted) state = RegisterState(failure: failure);
    }
  }
}
