import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Asks before an action that commits stock or money, or can't be undone.
/// Returns true only if the user confirmed.
Future<bool> showConfirmSheet(
  BuildContext context, {
  required String title,
  required List<String> facts,
  required String confirmLabel,
  bool danger = false,
}) async {
  final confirmed = await showModalBottomSheet<bool>(
    context: context,
    // Above the tab bar too, so nothing behind the question can be tapped.
    useRootNavigator: true,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) => _ConfirmSheet(
      title: title,
      facts: facts,
      confirmLabel: confirmLabel,
      danger: danger,
    ),
  );
  return confirmed ?? false;
}

class _ConfirmSheet extends StatelessWidget {
  const _ConfirmSheet({
    required this.title,
    required this.facts,
    required this.confirmLabel,
    required this.danger,
  });

  final String title;

  /// What will happen, one sentence each.
  final List<String> facts;

  final String confirmLabel;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    void confirm() => Navigator.pop(context, true);
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          Space.screen,
          Space.xl,
          Space.screen,
          Space.lg,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: AppText.title),
            for (final fact in facts)
              Padding(
                padding: const EdgeInsets.only(top: Space.md),
                child: Text(fact, style: AppText.body),
              ),
            const SizedBox(height: Space.xl),
            if (danger)
              AppButton.danger(label: confirmLabel, onPressed: confirm)
            else
              AppButton.primary(label: confirmLabel, onPressed: confirm),
            const SizedBox(height: Space.sm),
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: Text(AppLocalizations.of(context).notNow),
            ),
          ],
        ),
      ),
    );
  }
}
