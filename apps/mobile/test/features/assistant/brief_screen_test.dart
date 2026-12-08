import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/widgets/loading_rows.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/pump.dart';

const _headline = 'Deliver the beans today.';
const _offline = AppFailure(FailureKind.connection);

void main() {
  late MockAssistantRepository assistant;
  late StreamController<DailyBrief> brief;

  setUp(() {
    assistant = fakeAssistant(briefs: true);
    when(() => assistant.brief(rewrite: any(named: 'rewrite'))).thenAnswer((_) {
      brief = StreamController<DailyBrief>();
      return brief.stream;
    });
    when(() => assistant.ask(any())).thenAnswer(
      (_) => Stream.value((text: 'Start with the beans.', reading: false)),
    );
  });

  Future<void> openApp(WidgetTester tester, {double textScale = 1}) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    tester
      ..useSmallPhone(textScale: textScale)
      ..turnAnimationsOff();
    await tester.pumpWidget(
      ProviderScope(
        retry: (count, error) => null,
        overrides: [
          keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
          authRepositoryProvider.overrideWithValue(auth),
          quietHome().first,
          assistantRepositoryProvider.overrideWithValue(assistant),
        ],
        child: const AgriSyncApp(),
      ),
    );
    await tester.pump();
    await tester.pump(splashDuration);
    await tester.pumpAndSettle();
  }

  Future<void> finish(WidgetTester tester, DailyBrief written) async {
    brief.add(written);
    unawaited(brief.close());
    await tester.pumpAndSettle();
  }

  Future<void> openBrief(WidgetTester tester) async {
    await tester.tap(find.text(_headline));
    await tester.pumpAndSettle();
  }

  testWidgets('Home does not wait for it', (tester) async {
    await openApp(tester);
    expect(find.text('Writing it now'), findsOneWidget);
    expect(find.text('Nothing needs you right now.'), findsOneWidget);

    await finish(tester, testBrief());
    expect(find.text(_headline), findsOneWidget);
    expect(find.text('Nothing needs you right now.'), findsOneWidget);
  });

  testWidgets('Home is as before when briefs are off', (tester) async {
    assistant = fakeAssistant();
    await openApp(tester);
    expect(find.text("Today's brief"), findsNothing);
    expect(find.text('Ask'), findsOneWidget);
    verifyNever(() => assistant.brief(rewrite: any(named: 'rewrite')));
  });

  testWidgets('and when it fails', (tester) async {
    await openApp(tester);
    brief.addError(_offline);
    await tester.pumpAndSettle();
    expect(find.text("Today's brief"), findsNothing);
    expect(find.text('Nothing needs you right now.'), findsOneWidget);
  });

  testWidgets('loading, error, retry, then nothing written', (tester) async {
    await openApp(tester);
    await tester.tap(find.text('Writing it now'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(LoadingRows), findsOneWidget);

    brief.addError(_offline);
    await tester.pumpAndSettle();
    expect(find.textContaining("Can't reach the server"), findsOneWidget);

    await tester.tap(find.text('Try again'));
    await tester.pump();
    expect(find.byType(LoadingRows), findsOneWidget);
    unawaited(brief.close());
    await tester.pumpAndSettle();
    expect(find.text('There is no brief right now.'), findsOneWidget);
  });

  testWidgets('shows the parts there are', (tester) async {
    await openApp(tester);
    await finish(tester, testBrief(produce: 'Radish is ready on Friday.'));
    await openBrief(tester);
    expect(find.text('Okra is short.'), findsOneWidget);
    expect(find.text('Radish is ready on Friday.'), findsOneWidget);
    expect(find.text('Business'), findsOneWidget);
    expect(find.text('Weather'), findsNothing);
  });

  testWidgets('asking about it opens the assistant', (tester) async {
    await openApp(tester);
    await finish(tester, testBrief());
    await openBrief(tester);
    await tester.tap(find.text('Ask about this'));
    await tester.pumpAndSettle();
    expect(
      find.text("Tell me more about today's brief. What should I do first?"),
      findsOneWidget,
    );
    expect(
      find.text('Start with the beans.', findRichText: true),
      findsOneWidget,
    );
  });

  testWidgets('when a new one fails, the earlier one stays', (tester) async {
    await openApp(tester);
    await finish(tester, testBrief());
    await openBrief(tester);
    await tester.tap(find.text('Write again'));
    await tester.pump();
    verify(() => assistant.brief(rewrite: true)).called(1);
    brief.addError(_offline);
    await tester.pumpAndSettle();
    expect(find.textContaining("Can't reach the server"), findsOneWidget);
    expect(find.text(_headline), findsOneWidget);
  });

  testWidgets('fits at 200% text', (tester) async {
    await openApp(tester, textScale: 2);
    await finish(tester, testBrief(produce: 'Radish is ready on Friday.'));
    expect(tester.takeException(), isNull);
    await openBrief(tester);
    expect(tester.takeException(), isNull);
  });
}
