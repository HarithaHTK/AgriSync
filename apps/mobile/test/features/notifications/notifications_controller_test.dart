import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/notifications/application/notification_destination.dart';
import 'package:agrisync/features/notifications/application/notification_settings_controller.dart';
import 'package:agrisync/features/notifications/application/notifications_controller.dart';
import 'package:agrisync/features/notifications/data/notifications_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/notification_fakes.dart';

const _offline = AppFailure(FailureKind.connection);

void main() {
  late MockNotificationsRepository repository;
  late ProviderContainer container;

  setUpAll(() => registerFallbackValue(NotificationCategory.answer));

  setUp(() {
    repository = MockNotificationsRepository();
    when(repository.unreadCount).thenAnswer((_) async => 2);
    when(repository.page).thenAnswer(
      (_) async => testPage([testNotification()], nextBefore: 'n-1'),
    );
    container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage()),
        notificationsRepositoryProvider.overrideWithValue(repository),
      ],
    );
    addTearDown(container.dispose);
  });

  Future<List<NotificationDto>> load() {
    container.listen(notificationsProvider, (_, _) {});
    container.listen(notificationActionsProvider, (_, _) {});
    return container.read(notificationsProvider.future);
  }

  List<String> shown() => [
    for (final n in container.read(notificationsProvider).value!) n.id,
  ];

  test('older ones are added to the end, until there are no more', () async {
    when(() => repository.page(before: 'n-1'))
        .thenAnswer((_) async => testPage([testNotification(id: 'n-2')]));
    await load();
    expect(container.read(notificationsProvider.notifier).hasOlder, isTrue);

    await container.read(notificationActionsProvider.notifier).loadOlder();

    expect(shown(), ['n-1', 'n-2']);
    expect(container.read(notificationsProvider.notifier).hasOlder, isFalse);
  });

  test('older ones that fail to load keep the list and say why', () async {
    when(() => repository.page(before: 'n-1')).thenThrow(_offline);
    await load();

    await container.read(notificationActionsProvider.notifier).loadOlder();

    expect(shown(), ['n-1']);
    expect(container.read(notificationActionsProvider).failure, _offline);
  });

  test('marking one read updates it and the count', () async {
    when(() => repository.markRead('n-1'))
        .thenAnswer((_) async => testNotification(read: true));
    final items = await load();
    container.listen(unreadCountProvider, (_, _) {});
    await container.read(unreadCountProvider.future);

    await container.read(notificationsProvider.notifier).markRead(items.single);
    await container.read(unreadCountProvider.future);

    expect(container.read(notificationsProvider).value!.single.read, isTrue);
    verify(repository.unreadCount).called(2);
  });

  test('one already read is not marked again', () async {
    await load();
    await container
        .read(notificationsProvider.notifier)
        .markRead(testNotification(read: true));
    verifyNever(() => repository.markRead(any()));
  });

  test('marking all read loads the list again', () async {
    when(repository.markAllRead).thenAnswer((_) async {});
    await load();

    await container.read(notificationActionsProvider.notifier).markAllRead();

    verify(repository.markAllRead).called(1);
    verify(repository.page).called(2);
  });

  test('a switch shows what the server says', () async {
    const on = NotificationSettingDto(
      category: NotificationCategory.answer,
      enabled: true,
    );
    const off = NotificationSettingDto(
      category: NotificationCategory.answer,
      enabled: false,
    );
    when(repository.settings).thenAnswer((_) async => [on]);
    when(() => repository.setSetting(any(), enabled: false))
        .thenAnswer((_) async => [off]);
    container.listen(notificationSettingsProvider, (_, _) {});
    container.listen(notificationSwitchProvider, (_, _) {});
    await container.read(notificationSettingsProvider.future);

    await container
        .read(notificationSwitchProvider.notifier)
        .set(NotificationCategory.answer, enabled: false);

    expect(
      container.read(notificationSettingsProvider).value!.single.enabled,
      isFalse,
    );
  });

  test('only buyers open demands, and only suppliers open crops', () {
    final demand = testNotification(target: NotificationDtoTarget.demand);
    final crop = testNotification(target: NotificationDtoTarget.crop);
    expect(
      notificationDestination(demand, Role.buyer)?.path,
      '/demands/request-1',
    );
    expect(notificationDestination(demand, Role.seller), isNull);
    expect(
      notificationDestination(crop, Role.supplier)?.path,
      '/produce/request-1',
    );
    expect(notificationDestination(crop, Role.buyer), isNull);
    expect(
      notificationDestination(testNotification(targetId: null), Role.buyer),
      isNull,
    );
  });
}
