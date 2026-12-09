import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/offers/data/offers_repository.dart';
import 'package:agrisync/features/requests/data/requests_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/market_fakes.dart';
import '../../helpers/offer_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";

void main() {
  late MockRequestsRepository requests;
  late MockOffersRepository offers;

  setUp(() {
    requests = MockRequestsRepository();
    offers = MockOffersRepository();
    when(requests.receivedSupplyRequests)
        .thenAnswer((_) async => [testRequest()]);
    when(requests.receivedOfferRequests).thenAnswer((_) async => []);
    when(() => requests.acceptSupplyRequest(any(), force: any(named: 'force')))
        .thenAnswer((_) async {});
    when(() => requests.acceptOfferRequest(any())).thenAnswer((_) async {});
    when(() => requests.rejectSupplyRequest(any(), any()))
        .thenAnswer((_) async {});
  });

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
    await tester.tap(finder);
    await tester.pumpAndSettle();
  }

  Finder button(String label) => find.widgetWithText(FilledButton, label);
  Finder outlined(String label) => find.widgetWithText(OutlinedButton, label);

  Future<void> openMore(WidgetTester tester, {double textScale = 1}) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser(role: Role.seller));
    tester.useSmallPhone(textScale: textScale);
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          requestsRepositoryProvider.overrideWithValue(requests),
          offersRepositoryProvider.overrideWithValue(offers),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tap(tester, find.text('More'));
  }

  Future<void> openReceived(
    WidgetTester tester, {
    double textScale = 1,
    bool settle = true,
  }) async {
    await openMore(tester, textScale: textScale);
    await tester.tap(find.text('Requests received'));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
    }
  }

  Future<void> openRequest(WidgetTester tester) async {
    await openReceived(tester);
    await tap(tester, find.text('Tomatoes'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<SupplyRequest>>();
      when(requests.receivedSupplyRequests).thenAnswer((_) => answer.future);
      await openReceived(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows both kinds', (tester) async {
      when(requests.receivedOfferRequests)
          .thenAnswer((_) async => [testOfferRequest()]);
      await openReceived(tester);
      expect(
        find.text('Jane Farmer offers 30 kg at Rs. 90.00 per kg'),
        findsOneWidget,
      );
      expect(
        find.text('Jane Farmer wants 10 kg at Rs. 200.00 per kg'),
        findsOneWidget,
      );
      expect(find.text('Awaiting review'), findsNWidgets(2));
    });

    testWidgets('empty', (tester) async {
      when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
      await openReceived(tester);
      expect(
        find.text(
          'No requests yet. When someone sends you one, it appears here.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('error, then retry', (tester) async {
      when(requests.receivedOfferRequests).thenThrow(_offline);
      await openReceived(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(requests.receivedOfferRequests).thenAnswer((_) async => []);
      await tap(tester, find.text('Try again'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('answering', () {
    testWidgets('accepting asks first, and says what happens', (tester) async {
      await openRequest(tester);
      await tap(tester, button('Accept request'));
      expect(
        find.text(
          'It is added to your supplies, and they get an order to '
          'fill.',
        ),
        findsOneWidget,
      );
      await tap(tester, find.text('Not now'));
      verifyNever(
        () => requests.acceptSupplyRequest(any(), force: any(named: 'force')),
      );

      await tap(tester, button('Accept request'));
      await tap(tester, button('Accept request').last);
      verify(() => requests.acceptSupplyRequest('request-1')).called(1);
      expect(find.text('Request accepted'), findsOneWidget);
    });

    testWidgets('more than needed asks a second time', (tester) async {
      when(
        () => requests.acceptSupplyRequest(any(), force: any(named: 'force')),
      ).thenAnswer((call) async {
        if (call.namedArguments[#force] != true) {
          throw const AppFailure(
            FailureKind.conflict,
            serverMessages: ['That is over what you still need.'],
          );
        }
      });
      await openRequest(tester);
      await tap(tester, button('Accept request'));
      await tap(tester, button('Accept request').last);
      expect(find.text('That is over what you still need.'), findsOneWidget);
      await tap(tester, button('Accept anyway'));
      verify(() => requests.acceptSupplyRequest('request-1', force: true))
          .called(1);
    });

    testWidgets(
      "one already handled shows the server's message and refreshes",
      (tester) async {
        await openRequest(tester);
        when(
          () => requests.acceptSupplyRequest(any(), force: any(named: 'force')),
        ).thenThrow(
          const AppFailure(
            FailureKind.invalid,
            serverMessages: ['This request is already withdrawn.'],
          ),
        );
        when(requests.receivedSupplyRequests)
            .thenAnswer((_) async => [testRequest(status: 'WITHDRAWN')]);

        await tap(tester, button('Accept request'));
        await tap(tester, button('Accept request').last);

        expect(find.text('This request is already withdrawn.'), findsOneWidget);
        expect(find.text('Withdrawn'), findsOneWidget);
        expect(find.text('They withdrew this request.'), findsOneWidget);
        expect(button('Accept request'), findsNothing);
        expect(outlined('Reject request'), findsNothing);
      },
    );

    testWidgets('rejecting can say why', (tester) async {
      await openRequest(tester);
      await tap(tester, outlined('Reject request'));
      await tester.enterText(find.byType(TextField), ' Price too high ');
      await tap(tester, outlined('Reject request').last);
      verify(() => requests.rejectSupplyRequest('request-1', 'Price too high'))
          .called(1);
      expect(find.text('Request rejected'), findsOneWidget);
    });

    testWidgets('a reason is not required', (tester) async {
      await openRequest(tester);
      await tap(tester, outlined('Reject request'));
      await tap(tester, outlined('Reject request').last);
      verify(() => requests.rejectSupplyRequest('request-1', null)).called(1);
    });

    testWidgets('warns when it is more than there is', (tester) async {
      when(requests.receivedSupplyRequests).thenAnswer((_) async => []);
      when(requests.receivedOfferRequests)
          .thenAnswer((_) async => [testOfferRequest(exceedsAvailable: true)]);
      await openReceived(tester);
      await tap(tester, find.text('Carrots'));
      expect(find.textContaining('more than is left'), findsOneWidget);
    });

    testWidgets('an offer lists the requests waiting on it', (tester) async {
      final pending = testOfferRequest();
      when(offers.mine).thenAnswer(
        (_) async => [
          testOffer(pending: 1)
              .let((json) => json..['requests'] = [pending.toJson()]),
        ],
      );
      when(requests.receivedOfferRequests).thenAnswer((_) async => [pending]);
      await openMore(tester);
      await tap(tester, find.text('My stocks'));
      await tap(tester, find.text('On market'));
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, find.text('Jane Farmer'));
      expect(button('Accept request'), findsOneWidget);
    });
  });

  testWidgets('fits at 200% text', (tester) async {
    await openReceived(tester, textScale: 2);
    await tap(tester, find.text('Tomatoes'));
    await tap(tester, outlined('Reject request'));
    expect(tester.takeException(), isNull);
  });
}

extension on ProduceOffer {
  /// A copy with its JSON changed.
  ProduceOffer let(
    Map<String, Object?> Function(Map<String, Object?>) change,
  ) => ProduceOffer.fromJson(change(toJson()));
}
