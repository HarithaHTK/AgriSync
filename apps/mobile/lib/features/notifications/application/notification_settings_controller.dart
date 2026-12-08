import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/notifications/data/notifications_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final notificationSettingsProvider =
    AsyncNotifierProvider.autoDispose<
      NotificationSettings,
      List<NotificationSettingDto>
    >(NotificationSettings.new);

class NotificationSettings extends AsyncNotifier<List<NotificationSettingDto>> {
  @override
  Future<List<NotificationSettingDto>> build() {
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(notificationsRepositoryProvider).settings();
  }

  void show(List<NotificationSettingDto> settings) =>
      state = AsyncData(settings);
}

/// Switching one on or off.
final notificationSwitchProvider =
    NotifierProvider.autoDispose<NotificationSwitch, SendState>(
      NotificationSwitch.new,
    );

class NotificationSwitch extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<void> set(
    NotificationCategory category, {
    required bool enabled,
  }) async {
    if (state.busy) return;
    state = const SendState(busy: true);
    AppFailure? failure;
    try {
      final settings = await ref
          .read(notificationsRepositoryProvider)
          .setSetting(category, enabled: enabled);
      if (ref.mounted) {
        ref.read(notificationSettingsProvider.notifier).show(settings);
      }
    } on AppFailure catch (error) {
      failure = error;
    }
    if (ref.mounted) state = SendState(failure: failure);
  }
}
