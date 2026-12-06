import 'package:agrisync/app/app.dart';
import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../helpers/auth_fakes.dart';
import '../helpers/pump.dart';

void main() {
  late MockAuthRepository repository;

  setUp(() => repository = MockAuthRepository());

  Future<ProviderContainer> open(
    WidgetTester tester,
    MemoryStorage storage,
  ) async {
    tester.useSmallPhone();
    final container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(storage),
        authRepositoryProvider.overrideWithValue(repository),
      ],
    );
    addTearDown(container.dispose);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const AgriSyncApp(),
      ),
    );
    await tester.pumpAndSettle();
    return container;
  }

  final signInButton = find.widgetWithText(FilledButton, 'Sign in');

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
    expect(find.text('Signed in as Jane Farmer'), findsOneWidget);
    expect(signInButton, findsNothing);
  });

  testWidgets('opening the app offline does not sign out', (tester) async {
    when(() => repository.me())
        .thenThrow(const AppFailure(FailureKind.connection));
    final storage = MemoryStorage.signedIn();
    await open(tester, storage);
    expect(find.text('Signed in as Jane Farmer'), findsOneWidget);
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
    expect(find.text('Signed in as Jane Farmer'), findsOneWidget);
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
    expect(find.text('Signed in as Jane Farmer'), findsOneWidget);

    await container.read(sessionProvider.notifier).expire('tok-1');
    await tester.pumpAndSettle();

    expect(signInButton, findsOneWidget);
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
    await tester.tap(signInButton);
    await tester.pumpAndSettle();
    expect(find.text('Signed in as Jane Farmer'), findsOneWidget);
    expect(storage.values['session_token'], 'tok-1');

    await tester.tap(find.widgetWithText(OutlinedButton, 'Sign out'));
    await tester.pumpAndSettle();
    expect(signInButton, findsOneWidget);
    expect(storage.values, isEmpty);
  });
}
