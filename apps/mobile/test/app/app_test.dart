import 'dart:async';

import 'package:agrisync/app/app.dart';
import 'package:agrisync/app/splash_screen.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../helpers/auth_fakes.dart';
import '../helpers/home_fakes.dart';
import '../helpers/pump.dart';

void main() {
  late MockAuthRepository repository;

  setUp(() => repository = MockAuthRepository());

  Future<ProviderContainer> open(
    WidgetTester tester,
    MemoryStorage storage, {
    bool skipSplash = true,
  }) async {
    tester.useSmallPhone();
    final container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(storage),
        authRepositoryProvider.overrideWithValue(repository),
        ...quietHome(),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const AgriSyncApp(),
      ),
    );
    if (skipSplash) {
      await tester.pump(splashDuration);
      await tester.pumpAndSettle();
    }
    return container;
  }

  final signInButton = find.widgetWithText(FilledButton, 'Continue');
  // The first tab, with nothing to do.
  final home = find.text('Nothing needs you right now.');

  final tagline = find.text('From farm to buyer, in sync');

  testWidgets('opens on the splash for two seconds', (tester) async {
    await open(tester, MemoryStorage(), skipSplash: false);
    await tester.pump(const Duration(milliseconds: 1900));
    expect(tagline, findsOneWidget);
    expect(signInButton, findsNothing);

    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpAndSettle();
    expect(tagline, findsNothing);
    expect(signInButton, findsOneWidget);
  });

  testWidgets('stays on the splash while the saved sign-in is checked', (
    tester,
  ) async {
    final reply = Completer<User>();
    when(() => repository.me()).thenAnswer((_) => reply.future);
    await open(tester, MemoryStorage.signedIn(), skipSplash: false);

    await tester.pump(const Duration(seconds: 5));
    expect(tagline, findsOneWidget);

    reply.complete(testUser());
    await tester.pumpAndSettle();
    expect(home, findsOneWidget);
  });

  testWidgets('with no saved sign-in, opens on the sign-in screen', (
    tester,
  ) async {
    await open(tester, MemoryStorage());
    expect(signInButton, findsOneWidget);
    verifyNever(() => repository.me());
  });

  testWidgets('a saved sign-in survives a restart', (tester) async {
    when(() => repository.me()).thenAnswer((_) async => testUser());
    await open(tester, MemoryStorage.signedIn());
    expect(home, findsOneWidget);
    expect(signInButton, findsNothing);
  });

  testWidgets('opening the app offline does not sign out', (tester) async {
    when(() => repository.me())
        .thenThrow(const AppFailure(FailureKind.connection));
    final storage = MemoryStorage.signedIn();
    await open(tester, storage);
    expect(home, findsOneWidget);
    expect(storage.values['session_token'], 'tok-1');
  });

  testWidgets('offline with nothing saved offers a retry, not sign-in', (
    tester,
  ) async {
    when(() => repository.me())
        .thenThrow(const AppFailure(FailureKind.connection));
    final storage = MemoryStorage.signedIn(withUser: false);
    await open(tester, storage);
    expect(find.textContaining("Can't reach the server"), findsOneWidget);
    expect(storage.values['session_token'], 'tok-1');

    when(() => repository.me()).thenAnswer((_) async => testUser());
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(home, findsOneWidget);
  });

  testWidgets('a refused saved sign-in goes to sign-in', (tester) async {
    when(() => repository.me())
        .thenThrow(const AppFailure(FailureKind.signedOut));
    final storage = MemoryStorage.signedIn();
    await open(tester, storage);
    expect(signInButton, findsOneWidget);
    expect(storage.values, isEmpty);
  });

  testWidgets('a 401 on any later call returns to sign-in', (tester) async {
    when(() => repository.me()).thenAnswer((_) async => testUser());
    final container = await open(tester, MemoryStorage.signedIn());
    expect(home, findsOneWidget);

    await container.read(sessionProvider.notifier).expire('tok-1');
    await tester.pumpAndSettle();

    expect(signInButton, findsOneWidget);
  });

  testWidgets('"Sign up" opens register, and back returns to sign-in', (
    tester,
  ) async {
    await open(tester, MemoryStorage());

    final signUp = find.widgetWithText(TextButton, 'Sign up');
    await tester.ensureVisible(signUp);
    await tester.pump();
    await tester.tap(signUp);
    await tester.pumpAndSettle();
    expect(find.text('Sign up to AgriSync'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Sign in to AgriSync'), findsOneWidget);
  });

  testWidgets('signing in, then out', (tester) async {
    when(
      () => repository.signIn(email: 'jane@example.com', password: 'secret-pw'),
    ).thenAnswer((_) async => testSignIn());
    when(() => repository.signOut()).thenAnswer((_) async {});
    final storage = MemoryStorage();
    await open(tester, storage);

    await tester.enterText(find.byType(TextField).at(0), 'jane@example.com');
    await tester.enterText(find.byType(TextField).at(1), 'secret-pw');
    await tester.ensureVisible(signInButton);
    await tester.pump();
    await tester.tap(signInButton);
    await tester.pumpAndSettle();
    expect(home, findsOneWidget);
    expect(storage.values['session_token'], 'tok-1');

    await tester.tap(find.byTooltip('Profile'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    // Asks first.
    expect(find.text('Sign out?'), findsOneWidget);
    verifyNever(() => repository.signOut());
    await tester.tap(find.widgetWithText(FilledButton, 'Sign out'));
    await tester.pumpAndSettle();
    expect(signInButton, findsOneWidget);
    expect(storage.values, isEmpty);
  });
}
