import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/market/data/market_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockMarketRepository market;
  late MockRequestsRepository requests;

  setUpAll(
    () => registerFallbackValue(
      const SendSupplyRequestRequest(
        postId: '',
        quantity: 0,
        unitPrice: 0,
        date: '',
      ),
    ),
  );

  setUp(() {
    market = MockMarketRepository();
    requests = MockRequestsRepository();
    when(market.openNeeds).thenAnswer((_) async => [testNeed()]);
    when(market.insights).thenAnswer((_) async => testInsights());
    when(requests.supplyRequests).thenAnswer((_) async => []);
    when(() => market.send(any())).thenAnswer((_) async {});
  });

  /// The whole app, signed in and on the Market's Demands & orders tab.
  Future<void> openMarket(
    WidgetTester tester, {
    Role role = Role.supplier,
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: role));
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          marketRepositoryProvider.overrideWithValue(market),
          requestsRepositoryProvider.overrideWithValue(requests),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Market'));
    await tester.pumpAndSettle();
    // The tab bar scrolls, so a large text size can push it aside.
    await tester.ensureVisible(find.text('Demands & orders'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Demands & orders'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  final requestButton = find.widgetWithText(FilledButton, 'Request to supply');
  final sendButton = find.widgetWithText(FilledButton, 'Send request');
  Finder field(int i) => find.byType(TextField).at(i);

  SendSupplyRequestRequest sent() =>
      verify(() => market.send(captureAny())).captured.single
          as SendSupplyRequestRequest;

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<FeedPost>>();
      when(market.openNeeds).thenAnswer((_) => answer.future);
      await openMarket(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows what is needed, by whom and when', (tester) async {
      await openMarket(tester);
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(find.text('80 kg still needed'), findsOneWidget);
      expect(find.text('Nimal Perera, needed Mon, 4 Mar 2030'), findsOneWidget);
      expect(find.text('Awaiting review'), findsNothing);
    });

    testWidgets('shows the period when there is no due day', (tester) async {
      when(market.openNeeds).thenAnswer((_) async => [testNeed(dueDate: null)]);
      await openMarket(tester);
      expect(
        find.text('Nimal Perera, needed Mon, 4 Mar 2030 to Sun, 10 Mar 2030'),
        findsOneWidget,
      );
    });

    testWidgets('marks a need you have asked about', (tester) async {
      when(requests.supplyRequests).thenAnswer((_) async => [testRequest()]);
      await openMarket(tester);
      expect(find.text('Awaiting review'), findsOneWidget);
    });

    testWidgets('shows the needs even if your requests fail', (tester) async {
      when(requests.supplyRequests).thenThrow(_offline);
      await openMarket(tester);
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('searches by product', (tester) async {
      when(market.openNeeds).thenAnswer(
        (_) async => [testNeed(), testNeed(id: 'post-2', product: 'Leeks')],
      );
      await openMarket(tester);
      await tester.enterText(field(0), 'lee');
      await tester.pumpAndSettle();
      expect(find.text('Leeks'), findsOneWidget);
      expect(find.text('Tomatoes'), findsNothing);

      await tester.enterText(field(0), 'rice');
      await tester.pumpAndSettle();
      expect(
        find.text('Nothing matching "rice" needs supply right now.'),
        findsOneWidget,
      );

      await tap(tester, find.byTooltip('Clear search'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('empty', (tester) async {
      when(market.openNeeds).thenAnswer((_) async => []);
      await openMarket(tester);
      expect(
        find.text('Nothing needs supply right now. New needs appear here.'),
        findsOneWidget,
      );
    });

    testWidgets('error, then retry', (tester) async {
      when(market.openNeeds).thenThrow(_offline);
      await openMarket(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(market.openNeeds).thenAnswer((_) async => [testNeed()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('a failed refresh keeps the list', (tester) async {
      await openMarket(tester);
      when(market.openNeeds).thenThrow(_offline);
      await tester.fling(find.text('Tomatoes'), const Offset(0, 400), 1000);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('need', () {
    testWidgets('shows the facts', (tester) async {
      await openMarket(tester);
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('80 kg still needed'), findsOneWidget);
      expect(find.text('120 kg of 200 kg arranged'), findsOneWidget);
      expect(find.text('Buyer'), findsOneWidget);
      expect(find.text('Grade A'), findsOneWidget);
      expect(requestButton, findsOneWidget);
    });

    testWidgets('a buyer can only look', (tester) async {
      await openMarket(tester, role: Role.buyer);
      await tap(tester, find.text('Tomatoes'));
      expect(requestButton, findsNothing);
      expect(
        find.text("Buyer accounts can look, but can't offer to supply."),
        findsOneWidget,
      );
    });

    testWidgets('a pending request replaces the button', (tester) async {
      when(requests.supplyRequests).thenAnswer((_) async => [testRequest()]);
      await openMarket(tester);
      await tap(tester, find.text('Tomatoes'));
      expect(requestButton, findsNothing);
      await tester.scrollUntilVisible(
        find.text('To change your request, withdraw it in My requests first.'),
        200,
        scrollable: find.byType(Scrollable).last,
      );
    });

    testWidgets('loading, then error with a retry', (tester) async {
      final answer = Completer<List<FeedPost>>();
      when(market.openNeeds).thenAnswer((_) => answer.future);
      await openMarket(tester, settle: false);
      unawaited(
        GoRouter.of(tester.element(find.byType(LoadingRows)))
            .push('/market/post-1'),
      );
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);

      answer.completeError(_offline);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);

      when(market.openNeeds).thenAnswer((_) async => [testNeed()]);
      await tap(tester, find.text('Try again'));
      expect(requestButton, findsOneWidget);
    });

    testWidgets('says when it has gone', (tester) async {
      await openMarket(tester);
      when(market.openNeeds).thenAnswer((_) async => []);
      // Opened by its path, as a notification would.
      unawaited(
        GoRouter.of(tester.element(find.text('Tomatoes'))).push('/market/gone'),
      );
      await tester.pumpAndSettle();
      expect(find.text('This is no longer on the market.'), findsOneWidget);
      await tap(tester, find.text('Back to Market'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('request', () {
    Future<void> openForm(WidgetTester tester) async {
      await openMarket(tester);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, requestButton);
    }

    testWidgets('sends the filled in quantity and day', (tester) async {
      await openForm(tester);
      expect(find.byType(NavigationBar), findsNothing);
      await tester.enterText(field(1), '90.50');
      await tap(tester, sendButton);

      expect(sent().toJson(), {
        'postId': 'post-1',
        'quantity': 80,
        'unitPrice': 90.5,
        'date': '2030-03-04',
      });
      expect(find.text('Request sent'), findsOneWidget);
      expect(requestButton, findsOneWidget);
    });

    testWidgets('asks for a price before sending', (tester) async {
      await openForm(tester);
      await tap(tester, sendButton);
      expect(find.text('Enter your price.'), findsOneWidget);
      verifyNever(() => market.send(any()));
    });

    testWidgets("shows the server's reason and keeps the input", (
      tester,
    ) async {
      when(() => market.send(any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['The buyer still needs 40 kg.'],
        ),
      );
      await openForm(tester);
      // The post closes before the refetch: the form must stay.
      when(market.openNeeds).thenAnswer((_) async => []);
      await tester.enterText(field(1), '90');
      await tap(tester, sendButton);

      expect(find.text('The buyer still needs 40 kg.'), findsOneWidget);
      expect(find.text('90'), findsOneWidget);
    });

    testWidgets('names the chosen portion', (tester) async {
      when(market.openNeeds).thenAnswer(
        (_) async => [
          testNeed(
            portions: const [
              FeedPostPortion(
                id: 'portion-1',
                dueDate: '2030-03-05',
                quantity: 100,
                remaining: 30,
              ),
              FeedPostPortion(
                id: 'portion-2',
                dueDate: '2030-03-08',
                quantity: 100,
                remaining: 50,
              ),
            ],
          ),
        ],
      );
      await openForm(tester);
      await tap(tester, find.text('Fri, 8 Mar 2030'));
      await tester.enterText(field(1), '90');
      await tap(tester, sendButton);

      final request = sent();
      expect(request.portionId, 'portion-2');
      expect(request.quantity, 50);
      expect(request.date, '2030-03-08');
    });

    testWidgets('fits at 200% text', (tester) async {
      await openMarket(tester, textScale: 2);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, requestButton);
      expect(tester.takeException(), isNull);
    });
  });
}
