import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/home/application/home_controller.dart';
import 'package:agrisync/features/home/data/home_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/home_fakes.dart';

void main() {
  test('is empty only when every section is', () {
    expect(testHome().isEmpty, isTrue);
    expect(testHome(alerts: [testAlert()]).isEmpty, isFalse);
    expect(testHome(needs: [testShortage()]).isEmpty, isFalse);
  });

  test('is loaded again for the next person', () async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    when(auth.signOut).thenAnswer((_) async {});
    final home = MockHomeRepository();
    when(home.summary).thenAnswer((_) async => testHome());
    final container = ProviderContainer(
      retry: (count, error) => null,
      overrides: [
        keyValueStorageProvider.overrideWithValue(MemoryStorage.signedIn()),
        authRepositoryProvider.overrideWithValue(auth),
        homeRepositoryProvider.overrideWithValue(home),
      ],
    );
    addTearDown(container.dispose);
    await container.read(sessionProvider.future);
    expect(await container.read(homeProvider.future), isA<HomeSummary>());
    await container.read(sessionProvider.notifier).signOut();
    await container.read(homeProvider.future);
    verify(home.summary).called(2);
  });
}
