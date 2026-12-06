import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/features/auth/application/register_controller.dart';
import 'package:agrisync/features/auth/presentation/widgets/account_type_field.dart';
import 'package:agrisync/features/auth/presentation/widgets/auth_card.dart';
import 'package:agrisync/features/auth/presentation/widgets/info_sheet.dart';
import 'package:agrisync/features/auth/presentation/widgets/password_field.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirmPassword = TextEditingController();
  final _errors = GlobalKey();
  AccountType? _accountType;
  var _agreed = false;

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    _password.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  void _submit() {
    TextInput.finishAutofillContext();
    unawaited(
      ref
          .read(registerControllerProvider.notifier)
          .submit(
            firstName: _firstName.text,
            lastName: _lastName.text,
            email: _email.text,
            password: _password.text,
            confirmPassword: _confirmPassword.text,
            accountType: _accountType,
            agreed: _agreed,
          ),
    );
  }

  /// The button is far below the top of the form, where errors appear.
  void _showErrors() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final errors = _errors.currentContext;
      if (errors != null) {
        unawaited(Scrollable.ensureVisible(errors, alignment: 0.1));
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final register = ref.watch(registerControllerProvider);
    ref.listen(registerControllerProvider, (_, next) {
      if (next.failure != null || next.missing.isNotEmpty) _showErrors();
    });
    final enabled = !register.busy;

    return AuthCard(
      title: l10n.signUpTitle,
      children: [
        KeyedSubtree(
          key: _errors,
          child: FormErrors(
            messages: [
              if (register.missing.contains(RegisterMissing.accountType))
                l10n.chooseAccountType,
              if (register.missing.contains(RegisterMissing.agreement))
                l10n.agreeRequired,
              ...?register.failure?.messages(l10n),
            ],
          ),
        ),
        AccountTypeField(
          value: _accountType,
          enabled: enabled,
          onChanged: (type) => setState(() => _accountType = type),
        ),
        LabeledField(
          label: l10n.firstNameLabel,
          child: TextField(
            controller: _firstName,
            enabled: enabled,
            keyboardType: TextInputType.name,
            textCapitalization: TextCapitalization.words,
            // Keyboards "correct" names into other words.
            autocorrect: false,
            enableSuggestions: false,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.givenName],
          ),
        ),
        LabeledField(
          label: l10n.lastNameLabel,
          child: TextField(
            controller: _lastName,
            enabled: enabled,
            keyboardType: TextInputType.name,
            textCapitalization: TextCapitalization.words,
            autocorrect: false,
            enableSuggestions: false,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.familyName],
          ),
        ),
        LabeledField(
          label: l10n.emailLabel,
          child: TextField(
            controller: _email,
            enabled: enabled,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.email],
            autocorrect: false,
            enableSuggestions: false,
            decoration: InputDecoration(hintText: l10n.emailHint),
          ),
        ),
        _Labeled(
          label: l10n.passwordLabel,
          child: PasswordField(
            label: l10n.passwordLabel,
            hint: l10n.passwordHint,
            controller: _password,
            autofillHint: AutofillHints.newPassword,
            enabled: enabled,
            textInputAction: TextInputAction.next,
          ),
        ),
        _Labeled(
          label: l10n.confirmPasswordLabel,
          child: PasswordField(
            label: l10n.confirmPasswordLabel,
            hint: l10n.confirmPasswordHint,
            controller: _confirmPassword,
            autofillHint: AutofillHints.newPassword,
            enabled: enabled,
          ),
        ),
        Row(
          children: [
            Checkbox(
              value: _agreed,
              semanticLabel: '${l10n.agreeTo} ${l10n.privacyPolicy}',
              onChanged: enabled
                  ? (value) => setState(() => _agreed = value ?? false)
                  : null,
            ),
            Expanded(
              child: Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: Space.xs,
                children: [
                  Text(l10n.agreeTo),
                  TextButton(
                    style: TextButton.styleFrom(padding: EdgeInsets.zero),
                    onPressed: () => showInfoSheet(
                      context,
                      title: l10n.privacyPolicy,
                      body: l10n.privacyUnavailable,
                    ),
                    child: Text(l10n.privacyPolicy),
                  ),
                ],
              ),
            ),
          ],
        ),
        AppButton.primary(
          label: l10n.continueAction,
          busy: register.busy,
          onPressed: _submit,
        ),
        AuthSwitch(
          question: l10n.haveAccount,
          link: l10n.signInLink,
          onPressed: register.busy ? null : () => context.go('/login'),
        ),
      ],
    );
  }
}

/// A label above a field that labels itself for screen readers.
class _Labeled extends StatelessWidget {
  const _Labeled({required this.label, required this.child});

  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.sm,
      children: [
        ExcludeSemantics(child: Text(label, style: AppText.label)),
        child,
      ],
    );
  }
}
