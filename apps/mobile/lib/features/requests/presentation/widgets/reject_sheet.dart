import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/app_button.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// Asks before rejecting, with room to say why. The reason typed, which may be
/// empty, or null if the person backed out.
Future<String?> showRejectSheet(BuildContext context, {required String fact}) =>
    showModalBottomSheet<String>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => _RejectSheet(fact),
    );

class _RejectSheet extends StatefulWidget {
  const _RejectSheet(this.fact);

  final String fact;

  @override
  State<_RejectSheet> createState() => _RejectSheetState();
}

class _RejectSheetState extends State<_RejectSheet> {
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    // Above the keyboard.
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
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
              Text(l10n.rejectTitle, style: AppText.title),
              const SizedBox(height: Space.md),
              Text(widget.fact, style: AppText.body),
              const SizedBox(height: Space.lg),
              LabeledField(
                label: l10n.rejectReasonLabel,
                optional: true,
                child: TextField(
                  controller: _reason,
                  maxLength: 300,
                  minLines: 2,
                  maxLines: 4,
                  textCapitalization: TextCapitalization.sentences,
                ),
              ),
              const SizedBox(height: Space.lg),
              AppButton.danger(
                label: l10n.rejectRequest,
                onPressed: () => Navigator.pop(context, _reason.text.trim()),
              ),
              const SizedBox(height: Space.sm),
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: Text(l10n.notNow),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
