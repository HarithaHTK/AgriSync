import 'dart:async';

import 'package:agrisync/core/api/app_failure.dart';
import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/key_value_storage.dart';
import 'package:agrisync/features/auth/data/auth_repository.dart';
import 'package:agrisync/features/auth/presentation/register_screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';

import '../../helpers/auth_fakes.dart';
import '../../helpers/pump.dart';

void main() {
  late MockAuthRepository repository;
  late MemoryStorage storage;

  setUpAll(() => registerFallbackValue(AccountType.buyer));

  setUp(() {
    repository = MockAuthRepository();
    storage = MemoryStorage();
  });

  Future<AuthResponse> call() => repository.register(
    firstName: any(named: 'firstName'),
    lastName: any(named: 'lastName'),
    email: any(named: 'email'),
    password: any(named: 'password'),
    confirmPassword: any(named: 'confirmPassword'),
    accountType: any(named: 'accountType'),
  );

  Future<void> open(WidgetTester tester, {double textScale = 1}) =>
      tester.pumpScreen(
        const RegisterScreen(),
        textScale: textScale,
        overrides: [
          keyValueStorageProvider.overrideWithValue(storage),
          authRepositoryProvider.overrideWithValue(repository),
        ],
      );

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.ensureVisible(finder);
    await tester.pump();
    await tester.tap(finder);
    await tester.pump();
  }

  Future<void> fill(WidgetTester tester) async {
    const typed = [
      ' Nimal ',
      ' Perera ',
      ' nimal@example.com ',
      'secret-pw-1',
      'secret-pw-1',
    ];
    for (final (i, text) in typed.indexed) {
      await tester.enterText(find.byType(TextField).at(i), text);
    }
  }

  final send = find.widgetWithText(FilledButton, 'Continue');

  testWidgets('explains each kind of account and chooses none', (tester) async {
    await open(tester);

    for (final text in [
      'Buyer',
      'I want to buy produce',
      'Seller',
      'I want to sell produce',
      'Supplier',
      'I grow or produce goods',
    ]) {
      expect(find.text(text), findsOneWidget);
    }
    final group = tester.widget<RadioGroup<AccountType>>(
      find.byType(RadioGroup<AccountType>),
    );
    expect(group.groupValue, isNull);
  });

  testWidgets('creates the account with what was entered', (tester) async {
    when(call).thenAnswer((_) async => testSignIn());
    await open(tester);

    await tap(tester, find.text('Supplier'));
    await fill(tester);
    await tap(tester, find.byType(Checkbox));
    await tap(tester, send);

    verify(
      () => repository.register(
        firstName: 'Nimal',
        lastName: 'Perera',
        email: 'nimal@example.com',
        password: 'secret-pw-1',
        confirmPassword: 'secret-pw-1',
        accountType: AccountType.supplier,
      ),
    ).called(1);
    expect(storage.values['session_token'], 'tok-1');
  });

  testWidgets('asks for an account type and agreement before sending', (
    tester,
  ) async {
    await open(tester);
    await fill(tester);

    await tap(tester, send);

    expect(
      find.text('Choose whether you are a buyer, seller or supplier.'),
      findsOneWidget,
    );
    expect(find.text('Please agree to the Privacy Policy.'), findsOneWidget);
    verifyNever(call);
  });

  testWidgets('shows every message from the server and keeps the form', (
    tester,
  ) async {
    when(call).thenThrow(
      const AppFailure(
        FailureKind.invalid,
        serverMessages: [
          'Password must be at least 8 characters.',
          'Passwords do not match.',
        ],
      ),
    );
    await open(tester);
    await tap(tester, find.text('Buyer'));
    await fill(tester);
    await tap(tester, find.byType(Checkbox));

    await tap(tester, send);
    await tester.pumpAndSettle();

    expect(find.text('Passwords do not match.').hitTestable(), findsOneWidget);
    expect(
      find.text('Password must be at least 8 characters.'),
      findsOneWidget,
    );
    expect(find.text(' Nimal '), findsOneWidget);
    expect(storage.values, isEmpty);
  });

  testWidgets('says when the email is already registered', (tester) async {
    when(call).thenThrow(
      const AppFailure(
        FailureKind.conflict,
        serverMessages: ['An account with this email already exists.'],
      ),
    );
    await open(tester);
    await tap(tester, find.text('Seller'));
    await tap(tester, find.byType(Checkbox));
    await tap(tester, send);

    expect(
      find.text('An account with this email already exists.'),
      findsOneWidget,
    );
  });

  testWidgets('sends once while waiting', (tester) async {
    final reply = Completer<AuthResponse>();
    when(call).thenAnswer((_) => reply.future);
    await open(tester);
    await tap(tester, find.text('Buyer'));
    await tap(tester, find.byType(Checkbox));

    await tap(tester, send);
    await tester.tap(find.byType(FilledButton), warnIfMissed: false);
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    verify(call).called(1);
    reply.complete(testSignIn());
    await tester.pump();
  });

  testWidgets('the policy link says it is not available yet', (tester) async {
    await open(tester);

    await tap(tester, find.widgetWithText(TextButton, 'Privacy Policy'));
    await tester.pumpAndSettle();

    expect(
      find.text("The Privacy Policy page isn't available yet."),
      findsOneWidget,
    );
  });

  testWidgets('"next" on the password goes to the confirmation', (
    tester,
  ) async {
    await open(tester);
    final password = find.byType(TextField).at(3);
    await tester.ensureVisible(password);
    await tester.pump();
    await tester.tap(password);
    await tester.pump();

    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pump();

    final confirm = tester.state<EditableTextState>(
      find.descendant(
        of: find.byType(TextField).at(4),
        matching: find.byType(EditableText),
      ),
    );
    expect(confirm.widget.focusNode.hasFocus, isTrue);
  });

  testWidgets('the keyboard is told not to correct names', (tester) async {
    await open(tester);
    for (final i in [0, 1]) {
      final field = tester.widget<TextField>(find.byType(TextField).at(i));
      expect(field.autocorrect, isFalse);
      expect(field.enableSuggestions, isFalse);
    }
  });

  testWidgets('fits at 200% text, with targets large enough', (tester) async {
    await open(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
  });
}
