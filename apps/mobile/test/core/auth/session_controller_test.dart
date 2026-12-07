import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/auth/session_store.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';

void main() {
  late MockAuthRepository repository;

  setUp(() => repository = MockAuthRepository());

  ProviderContainer containerWith(MemoryStorage storage) {
    final container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(storage),
        authRepositoryProvider.overrideWithValue(repository),
      ],
    );
    addTearDown(container.dispose);
    return container;
  }

  const offline = AppFailure(FailureKind.connection);
  const refused = AppFailure(FailureKind.signedOut);

  group('opening the app', () {
    test('with no saved sign-in, nobody is signed in', () async {
      final container = containerWith(MemoryStorage());
      expect(await container.read(sessionProvider.future), isNull);
      verifyNever(() => repository.me());
    });

    test('with a saved token, asks the server who it is', () async {
      when(() => repository.me()).thenAnswer((_) async => testUser());
      final container = containerWith(MemoryStorage.signedIn(withUser: false));

      final user = await container.read(sessionProvider.future);

      expect(user?.firstName, 'Jane');
      final saved = await container.read(sessionStoreProvider).user();
      expect(saved?.email, 'jane@example.com');
    });

    test('offline, stays signed in as the saved user', () async {
      when(() => repository.me()).thenThrow(offline);
      final storage = MemoryStorage.signedIn();
      final container = containerWith(storage);

      final user = await container.read(sessionProvider.future);

      expect(user?.email, 'jane@example.com');
      expect(storage.values['session_token'], 'tok-1');
    });

    test('a server fault is not a sign-out either', () async {
      when(() => repository.me())
          .thenThrow(const AppFailure(FailureKind.server));
      final container = containerWith(MemoryStorage.signedIn());
      expect(await container.read(sessionProvider.future), isNotNull);
    });

    test(
      'offline with no saved user, reports the failure and keeps the token',
      () async {
        when(() => repository.me()).thenThrow(offline);
        final storage = MemoryStorage.signedIn(withUser: false);
        final container = containerWith(storage);

        await expectLater(
          container.read(sessionProvider.future),
          throwsA(isA<AppFailure>()),
        );
        expect(storage.values['session_token'], 'tok-1');
      },
    );

    test(
      'when the server refuses the token, signs out and forgets it',
      () async {
        when(() => repository.me()).thenThrow(refused);
        final storage = MemoryStorage.signedIn();
        final container = containerWith(storage);

        expect(await container.read(sessionProvider.future), isNull);
        expect(storage.values, isEmpty);
      },
    );
  });

  group('signing in', () {
    test('saves the token and the user', () async {
      when(() => repository.signIn(email: 'jane@example.com', password: 'pw'))
          .thenAnswer((_) async => testSignIn(token: 'new-token'));
      final storage = MemoryStorage();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container
          .read(sessionProvider.notifier)
          .signIn(email: 'jane@example.com', password: 'pw');

      expect(container.read(sessionProvider).value?.firstName, 'Jane');
      expect(storage.values['session_token'], 'new-token');
      expect(storage.values['session_user'], contains('jane@example.com'));
    });

    test('a wrong password throws and signs nobody in', () async {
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
      final storage = MemoryStorage();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await expectLater(
        container
            .read(sessionProvider.notifier)
            .signIn(email: 'a@b.c', password: 'x'),
        throwsA(isA<AppFailure>()),
      );

      expect(container.read(sessionProvider).value, isNull);
      expect(storage.values, isEmpty);
    });

    test('a reply without a token is a failure', () async {
      when(
        () => repository.signIn(
          email: any(named: 'email'),
          password: any(named: 'password'),
        ),
      ).thenAnswer(
        (_) async => AuthResponse(user: testUser(), redirectTo: '/supplier'),
      );
      final container = containerWith(MemoryStorage());
      await container.read(sessionProvider.future);

      await expectLater(
        container
            .read(sessionProvider.notifier)
            .signIn(email: 'a@b.c', password: 'x'),
        throwsA(isA<AppFailure>()),
      );
      expect(container.read(sessionProvider).value, isNull);
    });
  });

  group('registering', () {
    test('signs in as the new user', () async {
      when(
        () => repository.register(
          firstName: 'Jane',
          lastName: 'Farmer',
          email: 'jane@example.com',
          password: 'secret-pw-1',
          confirmPassword: 'secret-pw-1',
          accountType: AccountType.supplier,
        ),
      ).thenAnswer((_) async => testSignIn(token: 'new-token'));
      final storage = MemoryStorage();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container
          .read(sessionProvider.notifier)
          .register(
            firstName: 'Jane',
            lastName: 'Farmer',
            email: 'jane@example.com',
            password: 'secret-pw-1',
            confirmPassword: 'secret-pw-1',
            accountType: AccountType.supplier,
          );

      expect(container.read(sessionProvider).value?.firstName, 'Jane');
      expect(storage.values['session_token'], 'new-token');
    });
  });

  group('signing out', () {
    test('ends the session on the server and on the phone', () async {
      when(() => repository.me()).thenAnswer((_) async => testUser());
      when(() => repository.signOut()).thenAnswer((_) async {});
      final storage = MemoryStorage.signedIn();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container.read(sessionProvider.notifier).signOut();

      verify(() => repository.signOut()).called(1);
      expect(container.read(sessionProvider).value, isNull);
      expect(storage.values, isEmpty);
    });

    test('works without a connection', () async {
      when(() => repository.me()).thenAnswer((_) async => testUser());
      when(() => repository.signOut()).thenThrow(offline);
      final storage = MemoryStorage.signedIn();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container.read(sessionProvider.notifier).signOut();

      expect(container.read(sessionProvider).value, isNull);
      expect(storage.values, isEmpty);
    });
  });

  group('a 401 from any call', () {
    test('signs out', () async {
      when(() => repository.me()).thenAnswer((_) async => testUser());
      final storage = MemoryStorage.signedIn();
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container.read(sessionProvider.notifier).expire('tok-1');

      expect(container.read(sessionProvider).value, isNull);
      expect(storage.values, isEmpty);
    });

    test('for an old token does not end a newer sign-in', () async {
      when(() => repository.me()).thenAnswer((_) async => testUser());
      final storage = MemoryStorage.signedIn(token: 'tok-2');
      final container = containerWith(storage);
      await container.read(sessionProvider.future);

      await container.read(sessionProvider.notifier).expire('tok-1');

      expect(container.read(sessionProvider).value, isNotNull);
      expect(storage.values['session_token'], 'tok-2');
    });
  });
}
