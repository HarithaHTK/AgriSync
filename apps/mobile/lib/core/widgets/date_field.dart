import 'package:agrisync/core/format/format_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/labeled_field.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// A calendar day, chosen with the platform's date picker.
class DateField extends StatelessWidget {
  const DateField({
    required this.label,
    required this.value,
    required this.firstDate,
    required this.lastDate,
    required this.onChanged,
    this.optional = false,
    super.key,
  });

  final String label;
  final DateTime? value;
  final DateTime firstDate;
  final DateTime lastDate;
  final ValueChanged<DateTime> onChanged;
  final bool optional;

  Future<void> _pick(BuildContext context) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: value,
      firstDate: firstDate,
      lastDate: lastDate,
    );
    if (picked != null) onChanged(picked);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final locale = Localizations.localeOf(context).toString();
    final day = value;
    return LabeledField(
      label: label,
      optional: optional,
      child: Semantics(
        button: true,
        child: InkWell(
          borderRadius: Corners.control,
          onTap: () => _pick(context),
          child: InputDecorator(
            decoration: const InputDecoration(
              suffixIcon: Icon(Icons.calendar_today_outlined),
            ),
            child: Text(
              day == null
                  ? AppLocalizations.of(context).chooseDate
                  : formatDay(day, locale: locale),
              style: day == null
                  ? AppText.body.copyWith(color: colors.textMuted)
                  : AppText.body,
            ),
          ),
        ),
      ),
    );
  }
}
