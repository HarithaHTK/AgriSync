import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter/widgets.dart';

/// Puts a label above a field and links the two for screen readers.
class LabeledField extends StatelessWidget {
  const LabeledField({
    required this.label,
    required this.child,
    this.optional = false,
    super.key,
  });

  final String label;
  final bool optional;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return MergeSemantics(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: Space.sm,
        children: [
          Text(
            optional
                ? AppLocalizations.of(context).optionalField(label: label)
                : label,
            style: AppText.label,
          ),
          child,
        ],
      ),
    );
  }
}
