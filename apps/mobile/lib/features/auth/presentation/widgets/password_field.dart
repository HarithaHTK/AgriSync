import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// A password with a button to show what was typed. The visible label is the
/// caller's; [label] is read by screen readers.
class PasswordField extends StatefulWidget {
  const PasswordField({
    required this.label,
    required this.hint,
    required this.controller,
    required this.autofillHint,
    this.enabled = true,
    this.textInputAction = TextInputAction.done,
    this.onSubmitted,
    super.key,
  });

  final String label;
  final String hint;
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
    return Semantics(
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
  }
}
