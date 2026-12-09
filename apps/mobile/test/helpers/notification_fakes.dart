import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/features/notifications/data/notifications_repository.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mocktail/mocktail.dart';

class MockNotificationsRepository extends Mock
    implements NotificationsRepository {}

NotificationDto testNotification({
  String id = 'n-1',
  NotificationType type = NotificationType.supplyRequestReceived,
  NotificationDtoTarget? target = NotificationDtoTarget.requestReceived,
  String? targetId = 'request-1',
  String? actorName = 'Kamal Perera',
  String product = 'Tomatoes',
  String? date = '2026-12-09',
  String? note,
  bool read = false,
  DateTime? createdAt,
}) => NotificationDto(
  id: id,
  type: type,
  category: NotificationCategory.newRequest,
  target: target,
  targetId: targetId,
  actorName: actorName,
  product: product,
  quantity: 40,
  unit: 'kg',
  date: date,
  note: note,
  read: read,
  createdAt: createdAt ?? DateTime.utc(2026, 12, 8, 4, 30),
);

NotificationPageDto testPage(
  List<NotificationDto> items, {
  String? nextBefore,
}) => NotificationPageDto(items: items, nextBefore: nextBefore);

/// A repository with nothing in it, for screens that only show the bell.
Override noNotifications() {
  final repository = MockNotificationsRepository();
  when(repository.unreadCount).thenAnswer((_) async => 0);
  return notificationsRepositoryProvider.overrideWithValue(repository);
}
