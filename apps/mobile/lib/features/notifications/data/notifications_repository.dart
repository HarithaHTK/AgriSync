import 'package:agrisync/core/api/api_providers.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final notificationsRepositoryProvider = Provider<NotificationsRepository>(
  (ref) => NotificationsRepository(ref.watch(apiProvider)),
);

/// Your notifications, and which kinds you want.
class NotificationsRepository {
  NotificationsRepository(this._api);

  final AgriSyncApi _api;

  /// Newest first. [before] is the `nextBefore` of the page already shown.
  Future<NotificationPageDto> page({String? before}) =>
      apiCall(() => _api.notifications.getNotifications(before: before));

  Future<int> unreadCount() async {
    final count = await apiCall(_api.notifications.getNotificationsUnreadCount);
    return count.unread.toInt();
  }

  Future<NotificationDto> markRead(String id) =>
      apiCall(() => _api.notifications.postNotificationsByIdRead(id: id));

  Future<void> markAllRead() =>
      apiCall(_api.notifications.postNotificationsReadAll);

  Future<List<NotificationSettingDto>> settings() async {
    final settings = await apiCall(_api.notifications.getNotificationsSettings);
    return settings.categories;
  }

  Future<List<NotificationSettingDto>> setSetting(
    NotificationCategory category, {
    required bool enabled,
  }) async {
    final settings = await apiCall(
      () => _api.notifications.patchNotificationsSettings(
        body: UpdateNotificationSettingDto(
          category: category,
          enabled: enabled,
        ),
      ),
    );
    return settings.categories;
  }
}
