import 'dart:async';

import 'package:agrisync/core/api/generated/agri_sync_api.dart';
import 'package:agrisync/core/format/app_format.dart';
import 'package:agrisync/core/theme/app_colors.dart';
import 'package:agrisync/core/theme/app_sizes.dart';
import 'package:agrisync/core/theme/app_text.dart';
import 'package:agrisync/core/widgets/form_errors.dart';
import 'package:agrisync/core/widgets/list_row.dart';
import 'package:agrisync/core/widgets/row_group.dart';
import 'package:agrisync/core/widgets/status_chip.dart';
import 'package:agrisync/features/weather/application/weather_controller.dart';
import 'package:agrisync/features/weather/data/phone_position.dart';
import 'package:agrisync/l10n/generated/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

/// Home's weather, as in the web portal's top bar: the default location, else
/// where you are, at a glance. Opens the weather at every place. Shows
/// nothing while it loads, if it fails, or when the server has no weather.
class WeatherButton extends ConsumerWidget {
  const WeatherButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context);
    final summary = ref.watch(weatherProvider).value;
    if (summary == null) return const SizedBox.shrink();
    void open() => unawaited(showWeatherSheet(context));
    final main = summary.main;
    if (main == null) {
      return IconButton(
        tooltip: l10n.weatherAddPlaces,
        onPressed: open,
        icon: const Icon(Icons.place_outlined),
      );
    }
    return Semantics(
      button: true,
      label: l10n.weatherAt(
        place: main.name,
        degrees: _degrees(l10n, main.now?.temperature),
      ),
      excludeSemantics: true,
      child: InkWell(
        onTap: open,
        borderRadius: Corners.control,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: Sizes.touch),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: Space.sm),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              spacing: Space.xs,
              children: [
                WeatherIcon(main.now),
                Text(
                  _degrees(l10n, main.now?.temperature),
                  style: AppText.heading,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String _degrees(AppLocalizations l10n, num? temperature) => temperature == null
    ? l10n.weatherNoTemperature
    : l10n.weatherDegrees(degrees: temperature.round());

/// The weather the server names, as one of the app's own outline icons.
/// Drawn on the phone, so it shows in both themes and needs no download.
class WeatherIcon extends StatelessWidget {
  const WeatherIcon(this.now, {super.key});

  final WeatherSpotNow? now;

  @override
  Widget build(BuildContext context) => Icon(
    weatherIconFor(now),
    size: Sizes.weatherIcon,
    color: context.colors.textMuted,
  );
}

/// Google's condition types, such as `LIGHT_RAIN` or `PARTLY_CLOUDY`, by
/// what they look like.
IconData weatherIconFor(WeatherSpotNow? now) {
  final condition = now?.condition ?? '';
  bool has(String part) => condition.contains(part);
  if (has('THUNDER')) return Icons.thunderstorm_outlined;
  if (has('SNOW') || has('HAIL')) return Icons.ac_unit;
  if (has('RAIN') || has('SHOWER') || has('DRIZZLE')) {
    return Icons.water_drop_outlined;
  }
  if (has('WIND')) return Icons.air;
  if (has('PARTLY') || has('MOSTLY_CLEAR')) return Icons.wb_cloudy_outlined;
  if (has('CLEAR')) {
    return now?.isDaytime == false
        ? Icons.nightlight_outlined
        : Icons.wb_sunny_outlined;
  }
  return Icons.cloud_outlined;
}

Future<void> showWeatherSheet(BuildContext context) =>
    showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => const _WeatherSheet(),
    );

class _WeatherSheet extends ConsumerStatefulWidget {
  const _WeatherSheet();

  @override
  ConsumerState<_WeatherSheet> createState() => _WeatherSheetState();
}

class _WeatherSheetState extends ConsumerState<_WeatherSheet> {
  PositionAnswer? _answer;
  bool _asking = false;

  Future<void> _useHere() async {
    setState(() => _asking = true);
    final answer = await ref.read(weatherProvider.notifier).useHere();
    if (mounted) {
      setState(() {
        _asking = false;
        _answer = answer;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final colors = context.colors;
    final weather = ref.watch(weatherProvider);
    final summary = weather.value;
    if (summary == null) return const SizedBox.shrink();
    final spots = summary.spots;
    final muted = AppText.small.copyWith(color: colors.textMuted);
    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.only(bottom: Space.xl),
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: Space.screen),
          child: Text(l10n.weatherTitle, style: AppText.title),
        ),
        const SizedBox(height: Space.md),
        if (spots.isNotEmpty)
          RowGroup(children: [for (final spot in spots) _row(context, spot)]),
        Padding(
          padding: const EdgeInsets.fromLTRB(
            Space.screen,
            Space.md,
            Space.screen,
            0,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: Space.md,
            children: [
              if (summary.locations.isEmpty)
                Text(l10n.weatherNoPlaces, style: AppText.body),
              if (summary.here == null) ...[
                OutlinedButton.icon(
                  onPressed: _asking || weather.isLoading
                      ? null
                      : () => unawaited(_useHere()),
                  icon: const Icon(Icons.my_location),
                  label: Text(l10n.weatherUseHere),
                ),
                if (_answer case final answer?
                    when answer != PositionAnswer.allowed)
                  FormErrors(
                    messages: [
                      switch (answer) {
                        PositionAnswer.locationOff => l10n.weatherLocationOff,
                        PositionAnswer.blocked => l10n.weatherBlocked,
                        _ => l10n.weatherDenied,
                      },
                    ],
                  ),
                if (_answer == PositionAnswer.blocked)
                  TextButton(
                    onPressed: () => unawaited(
                      ref.read(phonePositionProvider).openSettings(),
                    ),
                    child: Text(l10n.openPhoneSettings),
                  ),
              ],
              Row(
                children: [
                  Expanded(
                    child: Text(
                      l10n.weatherUpdated(
                        time: context.format.time(summary.fetchedAt),
                      ),
                      style: muted,
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      Navigator.of(context).pop();
                      unawaited(GoRouter.of(context).push('/locations'));
                    },
                    child: Text(
                      summary.locations.isEmpty
                          ? l10n.weatherAddPlaces
                          : l10n.weatherManagePlaces,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _row(BuildContext context, WeatherSpot spot) {
    final l10n = AppLocalizations.of(context);
    final now = spot.now;
    final degrees = _degrees(l10n, now?.temperature);
    return ListRow(
      // Where you are has no id: it isn't one of your saved places.
      title: spot.id == null ? l10n.weatherHere : spot.name,
      icon: weatherIconFor(now),
      status: spot.isDefault
          ? StatusChip(label: l10n.weatherDefault, tone: StatusTone.success)
          : null,
      fact: switch (now?.description) {
        final description? => l10n.weatherNow(
          degrees: degrees,
          description: description,
        ),
        null when now == null => l10n.weatherUnavailable,
        null => degrees,
      },
      lines: [
        if (now?.rainChance case final chance?)
          l10n.weatherRainChance(percent: chance.round()),
      ],
    );
  }
}
