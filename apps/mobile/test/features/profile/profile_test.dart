import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/profile/data/profile_repository.dart';
import 'package:agrisync/features/profile/presentation/edit_profile_screen.dart';
import 'package:agrisync/features/profile/presentation/password_screen.dart';
import 'package:agrisync/features/profile/presentation/profile_screen.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/pump.dart';

class MockProfileRepository extends Mock implements ProfileRepository {}

void main() {
  late MockProfileRepository profile;
  late MemoryStorage storage;

  setUpAll(() {
    registerFallbackValue(const UpdateProfileRequest());
    registerFallbackValue(
      const ChangePasswordRequest(
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      ),
    );
  });

  setUp(() {
    profile = MockProfileRepository();
    storage = MemoryStorage.signedIn();
  });

  /// Opens [screen] with Jane already signed in.
  Future<ProviderContainer> open(
    WidgetTester tester,
    Widget screen, {
    double textScale = 1,
  }) async {
    final auth = MockAuthRepository();
    when(auth.me).thenAnswer((_) async => testUser());
    await tester.pumpScreen(
      // The session is loaded before the screen reads it, as in the app.
      Consumer(
        builder: (context, ref, _) => ref.watch(sessionProvider).hasValue
            ? screen
            : const SizedBox.shrink(),
      ),
      textScale: textScale,
      overrides: [
        keyValueStorageProvider.overrideWithValue(storage),
        authRepositoryProvider.overrideWithValue(auth),
        profileRepositoryProvider.overrideWithValue(profile),
      ],
    );
    await tester.pumpAndSettle();
    return ProviderScope.containerOf(tester.element(find.byWidget(screen)));
  }

  Finder field(int i) => find.byType(TextField).at(i);
  final save = find.widgetWithText(FilledButton, 'Save changes');
  final change = find.widgetWithText(FilledButton, 'Change password');

  Map<String, Object?> sent() =>
      (verify(() => profile.update(captureAny())).captured.single
              as UpdateProfileRequest)
          .toJson();

  group('profile', () {
    testWidgets('shows who is signed in and what can be done', (tester) async {
      await open(tester, const ProfileScreen());
      expect(find.text('JF'), findsOneWidget);
      expect(find.text('Supplier'), findsOneWidget);
      expect(find.text('Jane Farmer'), findsOneWidget);
      expect(find.text('jane@example.com'), findsOneWidget);
      expect(find.text('Edit profile'), findsOneWidget);
      expect(find.text('Change password'), findsOneWidget);
      expect(find.widgetWithText(OutlinedButton, 'Sign out'), findsOneWidget);
    });

    testWidgets('fits at 200% text', (tester) async {
      await open(tester, const ProfileScreen(), textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('edit profile', () {
    testWidgets('starts with the signed-in details', (tester) async {
      await open(tester, const EditProfileScreen());
      expect(find.text('Jane'), findsOneWidget);
      expect(find.text('jane@example.com'), findsOneWidget);
      expect(find.text('Current password'), findsNothing);
    });

    testWidgets('sends only what changed and updates the session', (
      tester,
    ) async {
      when(() => profile.update(any()))
          .thenAnswer((_) async => testUser(firstName: 'Janaki'));
      final container = await open(tester, const EditProfileScreen());

      await tester.enterText(field(0), ' Janaki ');
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(sent(), {'firstName': 'Janaki'});
      expect(container.read(sessionProvider).value?.firstName, 'Janaki');
      expect(storage.values['session_user'], contains('Janaki'));
      expect(find.text('Profile saved'), findsOneWidget);
    });

    testWidgets('asks for the password only when the email changes', (
      tester,
    ) async {
      when(() => profile.update(any()))
          .thenAnswer((_) async => testUser(email: 'new@example.com'));
      await open(tester, const EditProfileScreen());

      await tester.enterText(field(2), 'New@Example.com');
      await tester.pump();
      expect(find.text('Current password'), findsOneWidget);
      await tester.ensureVisible(field(3));
      await tester.enterText(field(3), 'secret-pw');
      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(sent(), {
        'email': 'New@Example.com',
        'currentPassword': 'secret-pw',
      });
      expect(find.text('Profile saved'), findsOneWidget);
    });

    testWidgets('sends nothing when nothing changed', (tester) async {
      await open(tester, const EditProfileScreen());
      await tester.tap(save);
      await tester.pumpAndSettle();
      verifyNever(() => profile.update(any()));
    });

    testWidgets('shows the server message and keeps what was typed', (
      tester,
    ) async {
      when(() => profile.update(any())).thenThrow(
        const AppFailure(
          FailureKind.conflict,
          serverMessages: ['An account with this email already exists.'],
        ),
      );
      await open(tester, const EditProfileScreen());
      await tester.enterText(field(0), 'Janaki');

      await tester.tap(save);
      await tester.pumpAndSettle();

      expect(
        find.text('An account with this email already exists.'),
        findsOneWidget,
      );
      expect(find.text('Janaki'), findsOneWidget);
      expect(find.text('Profile saved'), findsNothing);
    });

    testWidgets('fits at 200% text', (tester) async {
      await open(tester, const EditProfileScreen(), textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });

  group('change password', () {
    Future<void> fill(WidgetTester tester) async {
      await tester.enterText(field(0), 'old-password');
      await tester.enterText(field(1), 'new-password');
      await tester.enterText(field(2), 'new-password');
    }

    testWidgets('sends the three values and says it worked', (tester) async {
      when(() => profile.changePassword(any())).thenAnswer((_) async {});
      await open(tester, const PasswordScreen());
      await fill(tester);

      await tester.tap(change);
      await tester.pumpAndSettle();

      final request =
          verify(() => profile.changePassword(captureAny())).captured.single
              as ChangePasswordRequest;
      expect(request.toJson(), {
        'currentPassword': 'old-password',
        'newPassword': 'new-password',
        'confirmPassword': 'new-password',
      });
      expect(
        find.text('Password changed. Your other devices are signed out.'),
        findsOneWidget,
      );
      // This phone stays signed in.
      expect(storage.values['session_token'], 'tok-1');
    });

    testWidgets('shows why the server refused', (tester) async {
      when(() => profile.changePassword(any())).thenThrow(
        const AppFailure(
          FailureKind.invalid,
          serverMessages: ['Current password is incorrect.'],
        ),
      );
      await open(tester, const PasswordScreen());
      await fill(tester);

      await tester.tap(change);
      await tester.pumpAndSettle();

      expect(find.text('Current password is incorrect.'), findsOneWidget);
    });

    testWidgets('fits at 200% text', (tester) async {
      await open(tester, const PasswordScreen(), textScale: 2);
      expect(tester.takeException(), isNull);
    });
  });
}
