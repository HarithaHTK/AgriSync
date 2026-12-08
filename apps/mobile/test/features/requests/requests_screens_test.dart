import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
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
  late MockRequestsRepository requests;

  setUp(() {
    requests = MockRequestsRepository();
    when(requests.supplyRequests).thenAnswer((_) async => [testRequest()]);
    when(requests.offerRequests).thenAnswer((_) async => [testOfferRequest()]);
    when(() => requests.withdrawSupplyRequest(any())).thenAnswer((_) async {});
  });

  /// The whole app, signed in and on My requests.
  Future<void> openRequests(
    WidgetTester tester, {
    double textScale = 1,
    bool settle = true,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          requestsRepositoryProvider.overrideWithValue(requests),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('My requests'));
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

  final withdrawButton = find.widgetWithText(
    OutlinedButton,
    'Withdraw request',
  );

  /// The button in the sheet, which is above the one on the screen.
  Future<void> confirm(WidgetTester tester) async {
    await tap(tester, withdrawButton);
    await tap(tester, withdrawButton.last);
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<SupplyRequest>>();
      when(requests.supplyRequests).thenAnswer((_) => answer.future);
      await openRequests(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows both kinds', (tester) async {
      await openRequests(tester);
      expect(find.text('Supply 30 kg at Rs. 90.00 per kg'), findsOneWidget);
      expect(find.text('To Nimal Perera, on Mon, 4 Mar 2030'), findsOneWidget);
      expect(find.text('Buy 10 kg at Rs. 200.00 per kg'), findsOneWidget);
      expect(
        find.text('From Kamala Silva, on Tue, 5 Mar 2030'),
        findsOneWidget,
      );
      expect(find.text('Awaiting review'), findsNWidgets(2));
    });

    testWidgets('warns of a crop in trouble', (tester) async {
      when(requests.offerRequests).thenAnswer(
        (_) async => [
          testOfferRequest(status: 'ACCEPTED', planRisk: 'SHORTFALL'),
        ],
      );
      await openRequests(tester);
      expect(find.text('Harvest short'), findsOneWidget);
      await tap(tester, find.text('Carrots'));
      expect(find.text('Accepted'), findsOneWidget);
      expect(find.textContaining('came in below'), findsOneWidget);
      expect(withdrawButton, findsNothing);
    });

    testWidgets('empty, with a way to the market', (tester) async {
      when(requests.supplyRequests).thenAnswer((_) async => []);
      when(requests.offerRequests).thenAnswer((_) async => []);
      await openRequests(tester);
      expect(
        find.text(
          'No requests yet. Requests you send from Market appear here.',
        ),
        findsOneWidget,
      );
      expect(find.text('Open Market'), findsOneWidget);
    });

    testWidgets('error, then retry', (tester) async {
      when(requests.offerRequests).thenThrow(_offline);
      await openRequests(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(requests.offerRequests).thenAnswer((_) async => []);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });

    testWidgets('asks again when opened again', (tester) async {
      await openRequests(tester);
      when(requests.supplyRequests)
          .thenAnswer((_) async => [testRequest(status: 'REJECTED')]);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tap(tester, find.text('My requests'));
      expect(find.text('Rejected'), findsOneWidget);
    });
  });

  group('detail', () {
    testWidgets('withdraws after asking', (tester) async {
      await openRequests(tester);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, withdrawButton);
      await tap(tester, find.text('Not now'));
      verifyNever(() => requests.withdrawSupplyRequest(any()));

      when(requests.supplyRequests)
          .thenAnswer((_) async => [testRequest(status: 'WITHDRAWN')]);
      await confirm(tester);
      verify(() => requests.withdrawSupplyRequest('request-1')).called(1);
      expect(find.text('Request withdrawn'), findsOneWidget);
      expect(find.text('Withdrawn'), findsOneWidget);
      expect(withdrawButton, findsNothing);
    });

    testWidgets("shows the server's reason when it is too late", (
      tester,
    ) async {
      when(() => requests.withdrawSupplyRequest(any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['This request is already accepted.'],
        ),
      );
      await openRequests(tester);
      await tap(tester, find.text('Tomatoes'));
      when(requests.supplyRequests)
          .thenAnswer((_) async => [testRequest(status: 'ACCEPTED')]);
      await confirm(tester);

      expect(find.text('This request is already accepted.'), findsOneWidget);
      expect(find.text('Accepted'), findsOneWidget);
      expect(withdrawButton, findsNothing);
    });

    testWidgets('loading, error and gone', (tester) async {
      final answer = Completer<List<SupplyRequest>>();
      when(requests.supplyRequests).thenAnswer((_) => answer.future);
      await openRequests(tester, settle: false);
      unawaited(
        GoRouter.of(tester.element(find.byType(LoadingRows)))
            .push('/requests/missing'),
      );
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);

      answer.completeError(_offline);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);

      when(requests.supplyRequests).thenAnswer((_) async => []);
      await tap(tester, find.text('Try again'));
      expect(find.text('This request is no longer available.'), findsOneWidget);
      await tap(tester, find.text('Back to My requests'));
      expect(find.text('Carrots'), findsOneWidget);
    });

    testWidgets('fits at 200% text', (tester) async {
      await openRequests(tester, textScale: 2);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, withdrawButton);
      expect(tester.takeException(), isNull);
    });
  });
}
