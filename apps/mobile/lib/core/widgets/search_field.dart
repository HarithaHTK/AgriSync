import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:material_ui/material_ui.dart';

/// Finds something in a list. Softer than a form field, as it's optional.
class SearchField extends StatelessWidget {
  const SearchField({
    required this.controller,
    required this.hint,
    this.leading,
    this.trailing,
    this.onSubmitted,
    this.textCapitalization = TextCapitalization.none,
    this.autocorrect = true,
    super.key,
  });

  final TextEditingController controller;
  final String hint;
  final Widget? leading;
  final Widget? trailing;
  final ValueChanged<String>? onSubmitted;
  final TextCapitalization textCapitalization;
  final bool autocorrect;

  @override
  Widget build(BuildContext context) {
    final tone = context.colors.neutral;
    return TextField(
      controller: controller,
      textInputAction: TextInputAction.search,
      textCapitalization: textCapitalization,
      autocorrect: autocorrect,
      onSubmitted: onSubmitted,
      decoration: InputDecoration(
        fillColor: tone.background,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: Space.lg,
          vertical: Space.md,
        ),
        hintText: hint,
        hintStyle: AppText.body.copyWith(color: tone.text),
        prefixIcon: leading,
        prefixIconColor: tone.text,
        suffixIcon: trailing,
        suffixIconColor: tone.text,
        enabledBorder: const OutlineInputBorder(
          borderRadius: Corners.control,
          borderSide: BorderSide.none,
        ),
      ),
    );
  }
}
