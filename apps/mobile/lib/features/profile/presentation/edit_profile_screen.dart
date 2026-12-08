import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/widgets/action_scaffold.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/core/widgets/password_field.dart';
import 'package:agrisync/features/profile/application/profile_controller.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Changing your name and email.
class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void initState() {
    super.initState();
    final user = ref.read(sessionProvider).value;
    _firstName.text = user?.firstName ?? '';
    _lastName.text = user?.lastName ?? '';
    _email.text = user?.email ?? '';
    // The current password field appears once the email differs.
    _email.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _save(User user) async {
    final l10n = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    FocusScope.of(context).unfocus();
    final saved = await ref
        .read(profileControllerProvider.notifier)
        .save(
          current: user,
          firstName: _firstName.text,
          lastName: _lastName.text,
          email: _email.text,
          currentPassword: _password.text,
        );
    if (!saved || !mounted) return;
    messenger.showSnackBar(SnackBar(content: Text(l10n.profileSaved)));
    // Back to the profile, which shows what the server stored.
    unawaited(Navigator.of(context).maybePop());
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final user = ref.watch(sessionProvider).value;
    final send = ref.watch(profileControllerProvider);
    // Only while signing out, as the router leaves.
    if (user == null) return const SizedBox.shrink();
    final enabled = !send.busy;
    final emailChanged = _email.text.trim().toLowerCase() != user.email;

    return ActionScaffold(
      title: l10n.editProfile,
      actions: [
        AppButton.primary(
          label: l10n.saveChanges,
          busy: send.busy,
          onPressed: () => unawaited(_save(user)),
        ),
      ],
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: Space.lg,
          children: [
            FormErrors(messages: send.failure?.messages(l10n) ?? const []),
            LabeledField(
              label: l10n.firstNameLabel,
              child: TextField(
                controller: _firstName,
                enabled: enabled,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                autocorrect: false,
                enableSuggestions: false,
              ),
            ),
            LabeledField(
              label: l10n.lastNameLabel,
              child: TextField(
                controller: _lastName,
                enabled: enabled,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                autocorrect: false,
                enableSuggestions: false,
              ),
            ),
            LabeledField(
              label: l10n.emailLabel,
              child: TextField(
                controller: _email,
                enabled: enabled,
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                enableSuggestions: false,
              ),
            ),
            if (emailChanged)
              PasswordField(
                label: l10n.currentPasswordLabel,
                help: l10n.emailChangeNeedsPassword,
                controller: _password,
                autofillHint: AutofillHints.password,
                enabled: enabled,
              ),
          ],
        ),
      ],
    );
  }
}
