import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/profile/data/profile_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A form being sent: for the profile and for the password.
class SendState {
  const SendState({this.busy = false, this.failure});

  final bool busy;
  final AppFailure? failure;
}

final profileControllerProvider =
    NotifierProvider.autoDispose<ProfileController, SendState>(
      ProfileController.new,
    );

class ProfileController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// Sends what differs from [current]. True if it was saved, or there was
  /// nothing to save.
  Future<bool> save({
    required User current,
    required String firstName,
    required String lastName,
    required String email,
    required String currentPassword,
  }) async {
    if (state.busy) return false;
    final first = firstName.trim();
    final last = lastName.trim();
    final address = email.trim();
    final emailChanged = address.toLowerCase() != current.email;
    if (first == current.firstName &&
        last == current.lastName &&
        !emailChanged) {
      state = const SendState();
      return true;
    }
    state = const SendState(busy: true);
    // Kept in hand, so the saved user isn't lost if the screen is closed.
    final session = ref.read(sessionProvider.notifier);
    try {
      final user = await ref
          .read(profileRepositoryProvider)
          .update(
            UpdateProfileRequest(
              firstName: first == current.firstName ? null : first,
              lastName: last == current.lastName ? null : last,
              email: emailChanged ? address : null,
              currentPassword: emailChanged ? currentPassword : null,
            ),
          );
      await session.updateUser(user);
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    }
  }
}

final passwordControllerProvider =
    NotifierProvider.autoDispose<PasswordController, SendState>(
      PasswordController.new,
    );

class PasswordController extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  /// True if the password was changed.
  Future<bool> change({
    required String currentPassword,
    required String newPassword,
    required String confirmPassword,
  }) async {
    if (state.busy) return false;
    state = const SendState(busy: true);
    try {
      await ref
          .read(profileRepositoryProvider)
          .changePassword(
            ChangePasswordRequest(
              currentPassword: currentPassword,
              newPassword: newPassword,
              confirmPassword: confirmPassword,
            ),
          );
      if (ref.mounted) state = const SendState();
      return true;
    } on AppFailure catch (failure) {
      if (ref.mounted) state = SendState(failure: failure);
      return false;
    }
  }
}
