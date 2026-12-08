import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:agrisync/features/notifications/data/notifications_repository.dart';
import 'package:agrisync/features/notifications/presentation/notification_settings_screen.dart';
import 'package:agrisync/features/notifications/presentation/notifications_screen.dart';
import 'package:agrisync/features/orders/data/orders_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/notification_fakes.dart';
import '../../helpers/order_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockNotificationsRepository repository;

  setUpAll(() => registerFallbackValue(NotificationCategory.answer));

  setUp(() {
    repository = MockNotificationsRepository();
    when(repository.unreadCount).thenAnswer((_) async => 1);
    when(repository.page)
        .thenAnswer((_) async => testPage([testNotification()]));
  });

  List<Override> overrides() => [
    keyValueStorageProvider.overrideWithValue(MemoryStorage()),
    notificationsRepositoryProvider.overrideWithValue(repository),
  ];

  group('list', () {
    Future<void> open(WidgetTester tester, {double textScale = 1}) =>
        tester.pumpScreen(
          const NotificationsScreen(),
          overrides: overrides(),
          textScale: textScale,
        );

    testWidgets('groups them by day', (tester) async {
      final now = DateTime.now();
      DateTime noon(int daysAgo) =>
          DateTime(now.year, now.month, now.day - daysAgo, 12).toUtc();
      when(repository.page).thenAnswer(
        (_) async => testPage([
          testNotification(id: 'a', createdAt: noon(0)),
          testNotification(id: 'b', createdAt: noon(0)),
          testNotification(id: 'c', createdAt: noon(1)),
        ]),
      );
      await open(tester);
      await tester.pumpAndSettle();
      expect(find.text('Today'), findsOneWidget);
      expect(find.text('Yesterday'), findsOneWidget);
      expect(find.text('12:00'), findsWidgets);
    });

    testWidgets('loading', (tester) async {
      final answer = Completer<NotificationPageDto>();
      when(repository.page).thenAnswer((_) => answer.future);
      await open(tester);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete(testPage([]));
    });

    testWidgets('empty', (tester) async {
      when(repository.page).thenAnswer((_) async => testPage([]));
      await open(tester);
      await tester.pumpAndSettle();
      expect(find.textContaining('No notifications.'), findsOneWidget);
      expect(find.text('Mark all as read'), findsNothing);
    });

    testWidgets('error, then retry', (tester) async {
      when(repository.page).thenAnswer((_) async => throw _offline);
      await open(tester);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);

      when(repository.page)
          .thenAnswer((_) async => testPage([testNotification()]));
      await tester.tap(find.text('Try again'));
      await tester.pumpAndSettle();
      expect(find.text('Offer to supply'), findsOneWidget);
    });

    testWidgets('says what happened, and which are unread', (tester) async {
      when(repository.page).thenAnswer(
        (_) async => testPage([
          testNotification(),
          testNotification(
            id: 'n-2',
            type: NotificationType.requestRejected,
            note: 'Too expensive',
            read: true,
          ),
          testNotification(
            id: 'n-3',
            type: NotificationType.stockExpiring,
            actorName: null,
            read: true,
          ),
        ]),
      );
      await open(tester);
      await tester.pumpAndSettle();
      expect(
        find.text('Kamal Perera offers 40 kg of Tomatoes'),
        findsOneWidget,
      );
      expect(
        find.text(
          'Kamal Perera rejected 40 kg of Tomatoes. Reason: Too expensive',
        ),
        findsOneWidget,
      );
      expect(
        find.textContaining('40 kg of Tomatoes, best before'),
        findsOneWidget,
      );
      expect(find.text('New'), findsOneWidget);
      expect(find.text('Mark all as read'), findsOneWidget);
    });

    testWidgets('older ones can be shown', (tester) async {
      when(repository.page).thenAnswer(
        (_) async => testPage([testNotification()], nextBefore: 'n-1'),
      );
      when(() => repository.page(before: 'n-1')).thenAnswer(
        (_) async => testPage([testNotification(id: 'n-2', product: 'Leeks')]),
      );
      await open(tester);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Show older'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Leeks'), findsOneWidget);
      expect(find.text('Show older'), findsNothing);
    });

    testWidgets('fits at 200% text', (tester) async {
      await open(tester, textScale: 2);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  });

  group('settings', () {
    const all = [
      NotificationSettingDto(
        category: NotificationCategory.newRequest,
        enabled: true,
      ),
      NotificationSettingDto(
        category: NotificationCategory.reminder,
        enabled: true,
      ),
    ];

    Future<void> open(WidgetTester tester, {double textScale = 1}) =>
        tester.pumpScreen(
          const NotificationSettingsScreen(),
          overrides: overrides(),
          textScale: textScale,
        );

    testWidgets('loading', (tester) async {
      final answer = Completer<List<NotificationSettingDto>>();
      when(repository.settings).thenAnswer((_) => answer.future);
      await open(tester);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('empty', (tester) async {
      when(repository.settings).thenAnswer((_) async => []);
      await open(tester);
      await tester.pumpAndSettle();
      expect(find.textContaining('nothing to switch'), findsOneWidget);
    });

    testWidgets('error', (tester) async {
      when(repository.settings).thenAnswer((_) async => throw _offline);
      await open(tester);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
    });

    testWidgets('switches one off', (tester) async {
      when(repository.settings).thenAnswer((_) async => all);
      when(
        () => repository.setSetting(
          NotificationCategory.reminder,
          enabled: false,
        ),
      ).thenAnswer(
        (_) async => [
          all.first,
          const NotificationSettingDto(
            category: NotificationCategory.reminder,
            enabled: false,
          ),
        ],
      );
      await open(tester);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Reminders'));
      await tester.pumpAndSettle();
      final switches = tester.widgetList<SwitchListTile>(
        find.byType(SwitchListTile),
      );
      expect([for (final s in switches) s.value], [true, false]);
    });

    testWidgets('a failed switch stays as it was and says why', (tester) async {
      when(repository.settings).thenAnswer((_) async => all);
      when(() => repository.setSetting(any(), enabled: any(named: 'enabled')))
          .thenThrow(_offline);
      await open(tester);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Reminders'));
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);
      final switches = tester.widgetList<SwitchListTile>(
        find.byType(SwitchListTile),
      );
      expect([for (final s in switches) s.value], [true, true]);
    });

    testWidgets('fits at 200% text', (tester) async {
      when(repository.settings).thenAnswer((_) async => all);
      await open(tester, textScale: 2);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    });
  });

  group('in the app', () {
    Future<void> openApp(
      WidgetTester tester, {
      Role role = Role.supplier,
    }) async {
      final auth = MockAuthRepository();
      when(auth.me).thenAnswer((_) async => testUser(role: role));
      final home = MockHomeRepository();
      when(home.summary).thenAnswer((_) async => testHome());
      final requests = MockRequestsRepository();
      when(requests.receivedSupplyRequests)
          .thenAnswer((_) async => [testRequest()]);
      when(requests.receivedOfferRequests).thenAnswer((_) async => []);
      final orders = MockOrdersRepository();
      when(orders.list).thenAnswer((_) async => [testOrder(product: 'Leeks')]);
      tester.useSmallPhone();
      await tester.pumpWidget(
        ProviderScope(
          retry: (count, error) => null,
          overrides: [
            keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
            authRepositoryProvider.overrideWithValue(auth),
            homeRepositoryProvider.overrideWithValue(home),
            notificationsRepositoryProvider.overrideWithValue(repository),
            requestsRepositoryProvider.overrideWithValue(requests),
            ordersRepositoryProvider.overrideWithValue(orders),
            noAssistant(),
          ],
          child: const AgriSyncApp(),
        ),
      );
      await tester.pump();
      await tester.pump(splashDuration);
      await tester.pumpAndSettle();
    }

    for (final role in [Role.buyer, Role.seller, Role.supplier]) {
      testWidgets('$role sees the unread count on Home', (tester) async {
        when(repository.unreadCount).thenAnswer((_) async => 7);
        await openApp(tester, role: role);
        expect(find.byTooltip('Notifications, 7 unread'), findsOneWidget);
        expect(find.text('7'), findsOneWidget);
      });
    }

    testWidgets('more than 99 is shown as 99+', (tester) async {
      when(repository.unreadCount).thenAnswer((_) async => 140);
      await openApp(tester);
      expect(find.text('99+'), findsOneWidget);
    });

    testWidgets('no number when the count cannot be read', (tester) async {
      when(repository.unreadCount).thenAnswer((_) async => throw _offline);
      await openApp(tester);
      expect(find.byTooltip('Notifications'), findsOneWidget);
    });

    testWidgets('tapping one marks it read and opens it', (tester) async {
      when(() => repository.markRead('n-1'))
          .thenAnswer((_) async => testNotification(read: true));
      await openApp(tester);
      await tester.tap(find.byTooltip('Notifications, 1 unread'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Offer to supply'));
      await tester.pumpAndSettle();

      verify(() => repository.markRead('n-1')).called(1);
      expect(find.text('Accept request'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(NotificationsScreen), findsOneWidget);
    });

    testWidgets('opens a screen that belongs to a tab, and comes back', (
      tester,
    ) async {
      when(repository.page).thenAnswer(
        (_) async => testPage([
          testNotification(
            type: NotificationType.orderDue,
            target: NotificationDtoTarget.order,
            targetId: testOrder().id,
            read: true,
          ),
        ]),
      );
      await openApp(tester);
      await tester.tap(find.byTooltip('Notifications, 1 unread'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Order due'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Leeks'), findsWidgets);

      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.byType(NotificationsScreen), findsOneWidget);
    });

    testWidgets('settings are under More', (tester) async {
      when(repository.settings).thenAnswer((_) async => []);
      await openApp(tester);
      await tester.tap(
        find.descendant(
          of: find.byType(NavigationBar),
          matching: find.text('More'),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Notification settings'),
        100,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.tap(find.text('Notification settings'));
      await tester.pumpAndSettle();
      expect(find.byType(NotificationSettingsScreen), findsOneWidget);
    });
  });
}
