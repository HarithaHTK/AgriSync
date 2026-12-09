import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/format/business_day.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:material_ui/material_ui.dart';

/// One product on Market's Products tab: whether what's for sale and coming
/// covers what's wanted, in the web portal's words.
class ProductInsightRow extends StatelessWidget {
  const ProductInsightRow({required this.product, this.onTap, super.key});

  final MarketProductInsight product;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final format = context.format;
    String amount(num quantity) => format.quantity(quantity, product.unit);
    final (label, tone, verdict) = switch (product.status) {
      MarketProductInsightStatus.short => (
        l10n.balanceShort,
        StatusTone.danger,
        l10n.verdictShort(quantity: amount(-product.balance)),
      ),
      MarketProductInsightStatus.coveredLater => (
        l10n.balanceCoveredLater,
        StatusTone.warning,
        switch (product.nextFrom) {
          final day? => l10n.verdictCoveredLaterFrom(
            day: format.day(parseDay(day)),
          ),
          null => l10n.verdictCoveredLater,
        },
      ),
      MarketProductInsightStatus.covered => (
        l10n.balanceCovered,
        StatusTone.success,
        l10n.verdictCovered(quantity: amount(product.forSale - product.needed)),
      ),
      _ => (l10n.balanceSupplyOnly, StatusTone.info, l10n.verdictNoDemand),
    };
    return ListRow(
      title: product.product,
      status: StatusChip(label: label, tone: tone),
      fact: verdict,
      lines: [
        l10n.productAmounts(
          needed: amount(product.needed),
          forSale: amount(product.forSale),
          coming: amount(product.coming),
        ),
      ],
      onTap: onTap,
    );
  }
}
