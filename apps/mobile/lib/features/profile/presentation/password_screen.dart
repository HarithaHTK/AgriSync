import 'dart:async';

import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/password_field.dart';
import 'package:agrisync/features/profile/application/profile_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

class PasswordScreen extends ConsumerStatefulWidget {
  const PasswordScreen({super.key});

  @override
  ConsumerState<PasswordScreen> createState() => _PasswordScreenState();
}

class _PasswordScreenState extends ConsumerState<PasswordScreen> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _change() async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    TextInput.finishAutofillContext();
    final changed = await ref
        .read(passwordControllerProvider.notifier)
        .change(
          currentPassword: _current.text,
          newPassword: _next.text,
          confirmPassword: _confirm.text,
        );
    if (!changed || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.passwordChanged)));
    await navigator.maybePop();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final send = ref.watch(passwordControllerProvider);
    final enabled = !send.busy;
    return ActionScaffold(
      title: l10n.changePassword,
      actions: [
        AppButton.primary(
          label: l10n.changePassword,
          busy: send.busy,
          onPressed: () => unawaited(_change()),
        ),
      ],
      children: [
        AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: Space.lg,
            children: [
              FormErrors(messages: send.failure?.messages(l10n) ?? const []),
              PasswordField(
                label: l10n.currentPasswordLabel,
                controller: _current,
                autofillHint: AutofillHints.password,
                enabled: enabled,
                textInputAction: TextInputAction.next,
              ),
              PasswordField(
                label: l10n.newPasswordLabel,
                hint: l10n.newPasswordHint,
                controller: _next,
                autofillHint: AutofillHints.newPassword,
                enabled: enabled,
                textInputAction: TextInputAction.next,
              ),
              PasswordField(
                label: l10n.confirmNewPasswordLabel,
                controller: _confirm,
                autofillHint: AutofillHints.newPassword,
                enabled: enabled,
                onSubmitted: () => unawaited(_change()),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
