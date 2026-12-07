import 'package:agrisync/core/auth/session_controller.dart';
import 'package:agrisync/core/widgets/confirm_sheet.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

/// Signs out after asking, so a stray tap doesn't cost a password.
Future<void> confirmSignOut(BuildContext context, WidgetRef ref) async {
  final l10n = AppLocalizations.of(context);
  // Read now: the screen may be gone by the time the answer comes.
  final session = ref.read(sessionProvider.notifier);
  final confirmed = await showConfirmSheet(
    context,
    title: l10n.signOutTitle,
    facts: [l10n.signOutFact],
    confirmLabel: l10n.signOut,
  );
  if (confirmed) await session.signOut();
}
