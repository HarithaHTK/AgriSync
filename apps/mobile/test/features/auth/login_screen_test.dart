import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/auth/presentation/login_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/pump.dart';

void main() {
  late MockAuthRepository repository;
  late MemoryStorage storage;

  setUp(() {
    repository = MockAuthRepository();
    storage = MemoryStorage();
  });

  Future<void> open(WidgetTester tester, {double textScale = 1}) =>
      tester.pumpScreen(
        const LoginScreen(),
        textScale: textScale,
        overrides: [
          keyValueStorageProvider.overrideWithValue(storage),
          authRepositoryProvider.overrideWithValue(repository),
        ],
      );

  Future<void> fill(WidgetTester tester) async {
    await tester.enterText(find.byType(TextField).at(0), ' jane@example.com ');
    await tester.enterText(find.byType(TextField).at(1), 'secret-pw');
  }

  testWidgets('signs in with what was typed, without the stray spaces', (
    tester,
  ) async {
    when(
      () => repository.signIn(email: 'jane@example.com', password: 'secret-pw'),
    ).thenAnswer((_) async => testSignIn());
    await open(tester);
    await fill(tester);

    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Continue'));

    await tester.pump();

    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pump();

    verify(
      () => repository.signIn(email: 'jane@example.com', password: 'secret-pw'),
    ).called(1);
    expect(storage.values['session_token'], 'tok-1');
  });

  testWidgets('shows the server\'s message and keeps what was typed', (
    tester,
  ) async {
    when(
      () => repository.signIn(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenThrow(
      const AppFailure(
        FailureKind.signedOut,
        serverMessages: ['Invalid email or password.'],
      ),
    );
    await open(tester);
    await fill(tester);

    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Continue'));

    await tester.pump();

    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pump();

    expect(find.text('Invalid email or password.'), findsOneWidget);
    expect(find.text('secret-pw'), findsOneWidget);
    expect(storage.values, isEmpty);
  });

  testWidgets('says so when there is no connection', (tester) async {
    when(
      () => repository.signIn(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenThrow(const AppFailure(FailureKind.connection));
    await open(tester);
    await fill(tester);

    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Continue'));

    await tester.pump();

    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pump();

    expect(find.textContaining("Can't reach the server"), findsOneWidget);
  });

  testWidgets('sends once and shows it is working while waiting', (
    tester,
  ) async {
    final reply = Completer<AuthResponse>();
    when(
      () => repository.signIn(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).thenAnswer((_) => reply.future);
    await open(tester);
    await fill(tester);

    await tester.ensureVisible(find.widgetWithText(FilledButton, 'Continue'));

    await tester.pump();

    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pump();
    await tester.tap(find.byType(FilledButton), warnIfMissed: false);
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    verify(
      () => repository.signIn(
        email: any(named: 'email'),
        password: any(named: 'password'),
      ),
    ).called(1);

    reply.complete(testSignIn());
    await tester.pump();
  });

  testWidgets('the password is hidden until asked for', (tester) async {
    await open(tester);

    TextField password() => tester.widget(find.byType(TextField).at(1));
    expect(password().obscureText, isTrue);

    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(password().obscureText, isFalse);
  });

  testWidgets(
    '"Forgot password?" says an admin can reset it, with no contact details',
    (tester) async {
      await open(tester);

      await tester.ensureVisible(find.text('Forgot password?'));
      await tester.pump();
      await tester.tap(find.text('Forgot password?'));
      await tester.pumpAndSettle();

      expect(
        find.textContaining('An AgriSync admin can reset it'),
        findsOneWidget,
      );
      final shown = tester
          .widgetList<Text>(find.byType(Text))
          .map((t) => t.data ?? '')
          .join(' ');
      expect(shown, isNot(contains('@')));
      expect(shown, isNot(matches(RegExp(r'\d{5,}'))));

      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();
      expect(find.text('Forgot your password?'), findsNothing);
    },
  );

  testWidgets('is a card with the portal\'s title, and no "remember me"', (
    tester,
  ) async {
    await open(tester);
    expect(find.byType(Card), findsOneWidget);
    expect(find.text('Sign in to AgriSync'), findsOneWidget);
    expect(find.bySemanticsLabel('AgriSync'), findsOneWidget);
    expect(find.byType(Checkbox), findsNothing);
    expect(find.text('From farm to buyer, in sync'), findsNothing);
  });

  testWidgets('fits at 200% text', (tester) async {
    await open(tester, textScale: 2);
    expect(tester.takeException(), isNull);
  });
}
