import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/password_field.dart';
import 'package:agrisync/features/auth/application/login_controller.dart';
import 'package:agrisync/features/auth/presentation/widgets/auth_card.dart';
import 'package:agrisync/features/auth/presentation/widgets/info_sheet.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    TextInput.finishAutofillContext();
    ref
        .read(loginControllerProvider.notifier)
        .submit(email: _email.text, password: _password.text);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final login = ref.watch(loginControllerProvider);
    return AuthCard(
      title: l10n.signInTitle,
      children: [
        FormErrors(messages: login.failure?.messages(l10n) ?? const []),
        LabeledField(
          label: l10n.emailLabel,
          child: TextField(
            controller: _email,
            enabled: !login.busy,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            autofillHints: const [AutofillHints.email],
            autocorrect: false,
            enableSuggestions: false,
            decoration: InputDecoration(hintText: l10n.emailHint),
          ),
        ),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Wraps onto two lines when the text is large.
            Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: Space.sm,
              children: [
                ExcludeSemantics(
                  child: Text(l10n.passwordLabel, style: AppText.label),
                ),
                TextButton(
                  // Ends in line with the fields.
                  style: TextButton.styleFrom(padding: EdgeInsets.zero),
                  onPressed: () => showInfoSheet(
                    context,
                    title: l10n.forgotPasswordTitle,
                    body: l10n.forgotPasswordBody,
                  ),
                  child: Text(l10n.forgotPassword),
                ),
              ],
            ),
            PasswordField(
              showLabel: false,
              label: l10n.passwordLabel,
              hint: l10n.passwordHint,
              controller: _password,
              autofillHint: AutofillHints.password,
              enabled: !login.busy,
              onSubmitted: _submit,
            ),
          ],
        ),
        AppButton.primary(
          label: l10n.continueAction,
          busy: login.busy,
          onPressed: _submit,
        ),
        AuthSwitch(
          question: l10n.noAccount,
          link: l10n.signUpLink,
          onPressed: login.busy ? null : () => context.go('/login/register'),
        ),
      ],
    );
  }
}
