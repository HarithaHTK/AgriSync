import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Explains something, with only a way to close it.
Future<void> showInfoSheet(
  BuildContext context, {
  required String title,
  required String body,
}) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(
        Space.screen,
        Space.xl,
        Space.screen,
        Space.lg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Space.md,
        children: [
          Text(title, style: AppText.title),
          Text(body),
          const SizedBox(height: Space.md),
          AppButton.secondary(
            label: AppLocalizations.of(context).close,
            onPressed: () => Navigator.pop(context),
          ),
        ],
      ),
    ),
  ),
);
