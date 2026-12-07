import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// A password with a button to show what was typed. [label] goes above the
/// field; set [showLabel] to false when the screen lays the label out itself.
/// Screen readers get it either way.
class PasswordField extends StatefulWidget {
  const PasswordField({
    required this.label,
    required this.controller,
    required this.autofillHint,
    this.hint,
    this.help,
    this.showLabel = true,
    this.enabled = true,
    this.textInputAction = TextInputAction.done,
    this.onSubmitted,
    super.key,
  });

  final String label;
  final String? hint;

  /// A short line under the field.
  final String? help;

  final bool showLabel;
  final TextEditingController controller;
  final String autofillHint;
  final bool enabled;
  final TextInputAction textInputAction;
  final VoidCallback? onSubmitted;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  var _shown = false;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final field = Semantics(
      label: widget.label,
      child: TextField(
        controller: widget.controller,
        enabled: widget.enabled,
        obscureText: !_shown,
        textInputAction: widget.textInputAction,
        autofillHints: [widget.autofillHint],
        autocorrect: false,
        enableSuggestions: false,
        onSubmitted: widget.onSubmitted == null
            ? null
            : (_) => widget.onSubmitted!(),
        decoration: InputDecoration(
          hintText: widget.hint,
          helperText: widget.help,
          helperMaxLines: 3,
          // "Next" on the keyboard must reach the next field, not this button.
          suffixIcon: ExcludeFocusTraversal(
            child: IconButton(
              tooltip: _shown ? l10n.hidePassword : l10n.showPassword,
              icon: Icon(
                _shown
                    ? Icons.visibility_off_outlined
                    : Icons.visibility_outlined,
              ),
              onPressed: () => setState(() => _shown = !_shown),
            ),
          ),
        ),
      ),
    );
    if (!widget.showLabel) return field;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: Space.sm,
      children: [
        ExcludeSemantics(child: Text(widget.label, style: AppText.label)),
        field,
      ],
    );
  }
}
