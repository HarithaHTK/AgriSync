import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/assistant/data/assistant_repository.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/assistant_fakes.dart';
import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';
import '../../helpers/pump.dart';

void main() {
  late MockAssistantRepository assistant;
  late StreamController<AnswerSoFar> answer;

  setUp(() {
    assistant = fakeAssistant();
    when(() => assistant.ask(any())).thenAnswer((_) {
      answer = StreamController<AnswerSoFar>();
      return answer.stream;
    });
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

  Future<void> openAssistant(
    WidgetTester tester, {
    double textScale = 1,
  }) async {
    await openApp(tester, textScale: textScale);
    await tester.tap(find.text('Ask'));
    await tester.pumpAndSettle();
  }

  Future<void> send(WidgetTester tester, String question) async {
    await tester.enterText(find.byType(TextField), question);
    await tester.pump();
    await tester.tap(find.byTooltip('Send question'));
    await tester.pumpAndSettle();
  }

  testWidgets('Home has no button without AI on the server', (tester) async {
    assistant = fakeAssistant(enabled: false);
    await openApp(tester);
    expect(find.text('Ask'), findsNothing);
  });

  testWidgets('nor when that could not be checked', (tester) async {
    when(assistant.status).thenThrow(const AppFailure(FailureKind.connection));
    await openApp(tester);
    expect(find.text('Ask'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a suggested question is asked at once', (tester) async {
    await openAssistant(tester);
    await tester.tap(find.text('What should I do first today?'));
    await tester.pumpAndSettle();
    expect(find.text('Thinking'), findsOneWidget);

    answer.add((text: '', reading: true));
    await tester.pumpAndSettle();
    expect(find.text('Reading your data'), findsOneWidget);

    answer.add((text: '**Deliver** the beans\n\n---', reading: false));
    await tester.pumpAndSettle();
    expect(find.text('Deliver the beans', findRichText: true), findsOneWidget);
    expect(find.text('---', findRichText: true), findsNothing);
    expect(find.text('Reading your data'), findsNothing);
    await answer.close();
  });

  testWidgets('the button sends only when there is something to send', (
    tester,
  ) async {
    await openAssistant(tester);
    IconButton button() => tester.widget(
      find.ancestor(
        of: find.byIcon(Icons.arrow_upward),
        matching: find.byType(IconButton),
      ),
    );
    expect(button().onPressed, isNull);
    await send(tester, 'Will it rain?');
    expect(find.text('Will it rain?'), findsOneWidget);

    // Not while it is answering, and what was typed stays.
    await tester.enterText(find.byType(TextField), 'And tomorrow?');
    await tester.pump();
    expect(button().onPressed, isNull);
    await tester.testTextInput.receiveAction(TextInputAction.send);
    await tester.pump();
    expect(find.text('And tomorrow?'), findsOneWidget);
    verify(() => assistant.ask(any())).called(1);
  });

  testWidgets('a failure shows why, and asks again', (tester) async {
    await openAssistant(tester);
    await send(tester, 'Will it rain?');
    answer.addError(const AppFailure(FailureKind.connection));
    await tester.pumpAndSettle();
    expect(find.textContaining("Can't reach the server"), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Thinking'), findsOneWidget);
    expect(find.text('Will it rain?'), findsOneWidget);
  });

  testWidgets('the conversation is still there on coming back, until cleared', (
    tester,
  ) async {
    await openAssistant(tester);
    await send(tester, 'Will it rain?');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.widgetWithText(AppBar, 'Home'), findsOneWidget);
    await tester.tap(find.text('Ask'));
    await tester.pumpAndSettle();
    expect(find.text('Will it rain?'), findsOneWidget);

    await tester.tap(find.text('Clear'));
    await tester.pumpAndSettle();
    expect(find.text('Will it rain?'), findsNothing);
    expect(find.text('What should I do first today?'), findsOneWidget);
  });

  testWidgets('follows the answer, but not under someone who scrolled up', (
    tester,
  ) async {
    await openAssistant(tester);
    await send(tester, 'Tell me everything');
    String lines(int count) =>
        [for (var i = 0; i < count; i++) '- $i'].join('\n');
    ScrollPosition position() => tester
        .state<ScrollableState>(
          find
              .descendant(
                of: find.byType(SingleChildScrollView),
                matching: find.byType(Scrollable),
              )
              .first,
        )
        .position;

    answer.add((text: lines(40), reading: false));
    await tester.pumpAndSettle();
    expect(position().extentAfter, 0);

    await tester.drag(find.byType(SingleChildScrollView), const Offset(0, 300));
    await tester.pumpAndSettle();
    final reading = position().pixels;
    answer.add((text: lines(80), reading: false));
    await tester.pumpAndSettle();
    expect(position().pixels, reading);
  });

  testWidgets('fits at 200% text', (tester) async {
    await openAssistant(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    await send(tester, 'Which of my orders still need stock this week?');
    answer.add((
      text: '## Orders\n1. **Beans** for Green Hotel\n- 40 kg\nThat is all.',
      reading: true,
    ));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
