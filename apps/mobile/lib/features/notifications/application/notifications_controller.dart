import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/api/send_state.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/notifications/data/notifications_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// How many you haven't read, for the bell. Read again when asked, never
/// polled.
final unreadCountProvider = AsyncNotifierProvider<UnreadCount, int>(
  UnreadCount.new,
);

class UnreadCount extends AsyncNotifier<int> {
  @override
  Future<int> build() {
    // Loaded again for the next person who signs in.
    ref.watch(sessionProvider.select((session) => session.value?.id));
    return ref.watch(notificationsRepositoryProvider).unreadCount();
  }
}

/// Newest first, a page at a time. Loaded afresh each time it is opened.
final notificationsProvider =
    AsyncNotifierProvider.autoDispose<Notifications, List<NotificationDto>>(
      Notifications.new,
    );

class Notifications extends AsyncNotifier<List<NotificationDto>> {
  String? _nextBefore;

  /// Whether there are older ones to show.
  bool get hasOlder => _nextBefore != null;

  @override
  Future<List<NotificationDto>> build() async {
    ref.watch(sessionProvider.select((session) => session.value?.id));
    _nextBefore = null;
    final page = await ref.watch(notificationsRepositoryProvider).page();
    _nextBefore = page.nextBefore;
    return page.items;
  }

  Future<void> loadOlder() async {
    final before = _nextBefore;
    if (before == null) return;
    final page = await ref
        .read(notificationsRepositoryProvider)
        .page(before: before);
    // Refreshed meanwhile: these would be out of place.
    if (!ref.mounted || _nextBefore != before) return;
    _nextBefore = page.nextBefore;
    state = AsyncData([...?state.value, ...page.items]);
  }

  /// Quietly: one that couldn't be marked just stays unread.
  Future<void> markRead(NotificationDto notification) async {
    if (notification.read) return;
    // Kept in hand, so the count is right even if the screen is closed.
    final container = ref.container;
    try {
      final read = await ref
          .read(notificationsRepositoryProvider)
          .markRead(notification.id);
      if (ref.mounted) {
        state = AsyncData([
          for (final item in state.value ?? const <NotificationDto>[])
            item.id == read.id ? read : item,
        ]);
      }
      container.invalidate(unreadCountProvider);
    } on AppFailure {
      // Nothing to tell: what they tapped still opens.
    }
  }
}

/// Showing older notifications, and marking them all read.
final notificationActionsProvider =
    NotifierProvider.autoDispose<NotificationActions, SendState>(
      NotificationActions.new,
    );

class NotificationActions extends Notifier<SendState> {
  @override
  SendState build() => const SendState();

  Future<void> loadOlder() =>
      _run(() => ref.read(notificationsProvider.notifier).loadOlder());

  Future<void> markAllRead() => _run(() async {
    final container = ref.container;
    await ref.read(notificationsRepositoryProvider).markAllRead();
    container
      ..invalidate(unreadCountProvider)
      ..invalidate(notificationsProvider);
    try {
      await container.read(notificationsProvider.future);
    } on Object {
      // The screen shows why the list couldn't be loaded.
    }
  });

  Future<void> _run(Future<void> Function() action) async {
    if (state.busy) return;
    state = const SendState(busy: true);
    AppFailure? failure;
    try {
      await action();
    } on AppFailure catch (error) {
      failure = error;
    }
    if (ref.mounted) state = SendState(failure: failure);
  }
}
