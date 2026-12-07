import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/produce_plans/data/produce_plans_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/produce_fakes.dart';
import '../../helpers/pump.dart';

const _offline = AppFailure(FailureKind.connection);
const _offlineText =
    "Can't reach the server. Check your connection and try again.";
const _shortText = 'You sold 100 kg. Confirm the shortfall to go ahead.';

void main() {
  late MockProducePlansRepository produce;

  setUpAll(() {
    registerFallbackValue(
      const UpdateProducePlanStatusRequest(status: ProducePlanStatus.planned),
    );
    registerFallbackValue(
      const CreateProducePlanRequest(
        product: '',
        unit: CreateProducePlanRequestUnit.kg,
        expectedQuantity: 0,
        harvestFrom: '',
      ),
    );
  });

  setUp(() {
    produce = MockProducePlansRepository();
    when(produce.list).thenAnswer((_) async => [testPlan()]);
    when(() => produce.create(any())).thenAnswer((_) async {});
    when(() => produce.setStatus(any(), any()))
        .thenAnswer((_) async => testPlan(status: 'HARVESTED', lot: 'LOT-1'));
  });

  /// The whole app, signed in as a supplier and on My produce.
  Future<void> openProduce(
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
          producePlansRepositoryProvider.overrideWithValue(produce),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
    await tester.tap(find.text('My produce'));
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

  Finder button(String label) => find.widgetWithText(FilledButton, label);

  List<UpdateProducePlanStatusRequest> sent() =>
      verify(() => produce.setStatus('plan-1', captureAny())).captured
          .cast<UpdateProducePlanStatusRequest>();

  Future<void> openStatus(WidgetTester tester) async {
    await openProduce(tester);
    await tap(tester, find.text('Tomatoes'));
    await tap(tester, button('Update crop'));
  }

  group('list', () {
    testWidgets('loading', (tester) async {
      final answer = Completer<List<ProducePlan>>();
      when(produce.list).thenAnswer((_) => answer.future);
      await openProduce(tester, settle: false);
      expect(find.byType(LoadingRows), findsOneWidget);
      answer.complete([]);
    });

    testWidgets('shows crops in the field first, soonest on top', (
      tester,
    ) async {
      when(produce.list).thenAnswer(
        (_) async => [
          testPlan(
            id: 'a',
            product: 'Leeks',
            status: 'HARVESTED',
            harvestedQuantity: 40,
          ),
          testPlan(id: 'b', product: 'Beans', harvestFrom: '2030-05-01'),
          testPlan(id: 'c', product: 'Carrots'),
        ],
      );
      await openProduce(tester);
      double y(String name) => tester.getTopLeft(find.text(name)).dy;
      expect(y('Carrots'), lessThan(y('Beans')));
      expect(y('Beans'), lessThan(y('Leeks')));
      expect(find.text('40 kg harvested'), findsOneWidget);
      expect(find.text('Harvest Mon, 4 Mar 2030'), findsOneWidget);
    });

    testWidgets('empty', (tester) async {
      when(produce.list).thenAnswer((_) async => []);
      await openProduce(tester);
      expect(
        find.text('No crops yet. Add what you expect to grow.'),
        findsOneWidget,
      );
      expect(button('Add crop'), findsOneWidget);
    });

    testWidgets('error, then retry', (tester) async {
      when(produce.list).thenThrow(_offline);
      await openProduce(tester);
      expect(find.text(_offlineText), findsOneWidget);

      when(produce.list).thenAnswer((_) async => [testPlan()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('500 kg expected'), findsOneWidget);
    });

    testWidgets('a failed refresh keeps the list', (tester) async {
      await openProduce(tester);
      when(produce.list).thenThrow(_offline);
      await tester.drag(find.text('Tomatoes'), const Offset(0, 400));
      await tester.pumpAndSettle();
      expect(find.text('Tomatoes'), findsOneWidget);
      expect(find.text(_offlineText), findsOneWidget);
    });
  });

  group('add', () {
    testWidgets('asks for what is required', (tester) async {
      await openProduce(tester);
      await tap(tester, button('Add crop'));
      await tap(tester, button('Add crop'));
      expect(find.text('Enter the product.'), findsOneWidget);
      expect(find.text('Choose when you expect to harvest.'), findsOneWidget);
      verifyNever(() => produce.create(any()));
    });

    testWidgets('sends the crop and goes back', (tester) async {
      await openProduce(tester);
      await tap(tester, button('Add crop'));
      await tester.enterText(find.byType(TextField).at(0), ' Leeks ');
      await tester.enterText(find.byType(TextField).at(1), '120');
      await tap(tester, find.text('Choose a date'));
      await tap(tester, find.text('15'));
      await tap(tester, find.text('OK'));
      await tap(tester, button('Add crop'));

      final request =
          verify(() => produce.create(captureAny())).captured.single
              as CreateProducePlanRequest;
      final json = request.toJson();
      expect(json.keys, {'product', 'unit', 'expectedQuantity', 'harvestFrom'});
      expect(json['product'], 'Leeks');
      expect(json['unit'], 'kg');
      expect(json['expectedQuantity'], 120);
      expect(find.text('Crop added'), findsOneWidget);
    });
  });

  group('crop', () {
    testWidgets('shows what is sold and on the market', (tester) async {
      when(produce.list)
          .thenAnswer((_) async => [testPlan(committed: 100, onMarket: true)]);
      await openProduce(tester);
      await tap(tester, find.text('Tomatoes'));
      expect(find.text('Sold before harvest'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('2 requests awaiting you'),
        200,
        scrollable: find.byType(Scrollable).last,
      );
    });

    testWidgets('a harvested crop cannot be updated', (tester) async {
      when(produce.list).thenAnswer(
        (_) async => [
          testPlan(status: 'HARVESTED', harvestedQuantity: 480, lot: 'LOT-1'),
        ],
      );
      await openProduce(tester);
      await tap(tester, find.text('Tomatoes'));
      expect(button('Update crop'), findsNothing);
      expect(find.text('LOT-1'), findsOneWidget);
    });

    testWidgets('loading, error and gone', (tester) async {
      final answer = Completer<List<ProducePlan>>();
      when(produce.list).thenAnswer((_) => answer.future);
      await openProduce(tester, settle: false);
      unawaited(
        GoRouter.of(tester.element(find.byType(LoadingRows)))
            .push('/produce/missing'),
      );
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.byType(LoadingRows), findsOneWidget);

      answer.completeError(_offline);
      await tester.pumpAndSettle();
      expect(find.text(_offlineText), findsOneWidget);

      when(produce.list).thenAnswer((_) async => [testPlan()]);
      await tap(tester, find.text('Try again'));
      expect(find.text('This crop is no longer in your list.'), findsOneWidget);
      await tap(tester, find.text('Back to My produce'));
      expect(find.text('Tomatoes'), findsOneWidget);
    });
  });

  group('status', () {
    testWidgets('a growing crop starts on harvest, filled in', (tester) async {
      await openStatus(tester);
      await tap(tester, button('Record harvest'));

      final request = sent().single;
      expect(request.status, ProducePlanStatus.harvested);
      expect(request.harvestedQuantity, 500);
      expect(request.date, isNotNull);
      expect(request.confirmShortfall, isNull);
      expect(find.text('Harvest recorded as lot LOT-1'), findsOneWidget);
    });

    testWidgets('a short harvest asks before confirming it', (tester) async {
      when(() => produce.setStatus(any(), any())).thenAnswer((call) async {
        final request =
            call.positionalArguments[1] as UpdateProducePlanStatusRequest;
        if (request.confirmShortfall != true) {
          throw const AppFailure(
            FailureKind.conflict,
            serverMessages: [_shortText],
          );
        }
        return testPlan(status: 'HARVESTED', lot: 'LOT-1');
      });
      await openStatus(tester);
      await tester.enterText(find.byType(TextField).first, '50');
      await tap(tester, button('Record harvest'));
      expect(find.text(_shortText), findsOneWidget);

      // Saying no sends nothing more, and keeps what was typed.
      await tap(tester, find.text('Not now'));
      expect(sent().map((r) => r.confirmShortfall), [null]);
      expect(find.text('50'), findsOneWidget);

      await tap(tester, button('Record harvest'));
      await tap(tester, button('Record harvest').last);
      final requests = sent();
      expect(requests.map((r) => r.confirmShortfall), [null, true]);
      expect(requests.last.harvestedQuantity, 50);
    });

    testWidgets('failing a crop asks first', (tester) async {
      when(produce.list)
          .thenAnswer((_) async => [testPlan(committed: 100, onMarket: true)]);
      await openStatus(tester);
      await tap(tester, find.text('Failed'));
      await tap(tester, button('Save status'));
      expect(find.textContaining('100 kg already sold'), findsOneWidget);
      await tap(tester, find.text('Not now'));
      verifyNever(() => produce.setStatus(any(), any()));

      await tap(tester, button('Save status'));
      await tap(tester, find.widgetWithText(OutlinedButton, 'Mark as failed'));
      expect(sent().single.status, ProducePlanStatus.failed);
    });

    testWidgets('fits at 200% text', (tester) async {
      await openProduce(tester, textScale: 2);
      await tap(tester, find.text('Tomatoes'));
      await tap(tester, button('Update crop'));
      expect(tester.takeException(), isNull);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tap(tester, button('Add crop'));
      expect(tester.takeException(), isNull);
    });
  });
}
