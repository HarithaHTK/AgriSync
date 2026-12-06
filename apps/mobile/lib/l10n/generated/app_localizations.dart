import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[Locale('en')];

  /// Product name. Don't translate.
  ///
  /// In en, this message translates to:
  /// **'AgriSync'**
  String get appName;

  /// Button that repeats a failed load.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get tryAgain;

  /// Button that closes a confirmation without doing anything.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get notNow;

  /// Read by screen readers while a list loads.
  ///
  /// In en, this message translates to:
  /// **'Loading'**
  String get loading;

  /// Shown in an empty date field.
  ///
  /// In en, this message translates to:
  /// **'Choose a date'**
  String get chooseDate;

  /// Label of a field that can be left empty.
  ///
  /// In en, this message translates to:
  /// **'{label} (optional)'**
  String optionalField({required String label});

  /// An amount in Sri Lankan rupees, already formatted.
  ///
  /// In en, this message translates to:
  /// **'Rs. {amount}'**
  String money({required String amount});

  /// Such as 120 kg.
  ///
  /// In en, this message translates to:
  /// **'{quantity} {unit}'**
  String quantityWithUnit({required String quantity, required String unit});

  /// Such as Rs. 90.00 per kg.
  ///
  /// In en, this message translates to:
  /// **'{price} per {unit}'**
  String pricePerUnit({required String price, required String unit});

  /// No connection, or the server took too long.
  ///
  /// In en, this message translates to:
  /// **'Can\'t reach the server. Check your connection and try again.'**
  String get failureConnection;

  /// The server refused a form without saying why.
  ///
  /// In en, this message translates to:
  /// **'Check what you entered and try again.'**
  String get failureInvalid;

  /// The session ended.
  ///
  /// In en, this message translates to:
  /// **'Sign in to continue.'**
  String get failureSignedOut;

  /// The user's role or account may not see or do this.
  ///
  /// In en, this message translates to:
  /// **'You don\'t have access to this.'**
  String get failureNotAllowed;

  /// The item was deleted or never existed.
  ///
  /// In en, this message translates to:
  /// **'This is no longer available.'**
  String get failureNotFound;

  /// Someone else acted first, and the server didn't explain.
  ///
  /// In en, this message translates to:
  /// **'This has changed. Check it and try again.'**
  String get failureConflict;

  /// A fault on the server or in the app.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Try again.'**
  String get failureServer;

  /// Button that closes a message.
  ///
  /// In en, this message translates to:
  /// **'Close'**
  String get close;

  /// Title of the sign-in card. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Sign in to AgriSync'**
  String get signInTitle;

  /// Label of the email field.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get emailLabel;

  /// Label of the password field.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get passwordLabel;

  /// Button that sends the sign-in or register form.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get continueAction;

  /// Tooltip of the button that shows the typed password.
  ///
  /// In en, this message translates to:
  /// **'Show password'**
  String get showPassword;

  /// Tooltip of the button that hides the typed password.
  ///
  /// In en, this message translates to:
  /// **'Hide password'**
  String get hidePassword;

  /// Link under the password field.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get forgotPassword;

  /// Title of the message shown by the link.
  ///
  /// In en, this message translates to:
  /// **'Forgot your password?'**
  String get forgotPasswordTitle;

  /// Tells people how to get a new password. It must not name an email address or phone number.
  ///
  /// In en, this message translates to:
  /// **'An AgriSync admin can reset it for you. Ask them, then sign in with the new password.'**
  String get forgotPasswordBody;

  /// Button that ends the session.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// Tagline under the logo. The same line as on the web portal's sign-in page.
  ///
  /// In en, this message translates to:
  /// **'From farm to buyer, in sync'**
  String get brandTagline;

  /// One-line description under the tagline. {audience} is shown in bold.
  ///
  /// In en, this message translates to:
  /// **'A demand-driven agricultural supply chain platform connecting {audience} in one place.'**
  String brandDescription({required String audience});

  /// Who the platform connects. Shown in bold inside the description.
  ///
  /// In en, this message translates to:
  /// **'growers and buyers'**
  String get brandAudience;

  /// Shown in the empty email field.
  ///
  /// In en, this message translates to:
  /// **'Your email'**
  String get emailHint;

  /// Shown in the empty password field.
  ///
  /// In en, this message translates to:
  /// **'Your password'**
  String get passwordHint;

  /// Title of the register card. The same as on the web portal.
  ///
  /// In en, this message translates to:
  /// **'Sign up to AgriSync'**
  String get signUpTitle;

  /// Before the link to the register screen.
  ///
  /// In en, this message translates to:
  /// **'Don\'t have an account?'**
  String get noAccount;

  /// Link that opens the register screen.
  ///
  /// In en, this message translates to:
  /// **'Sign up'**
  String get signUpLink;

  /// Before the link back to sign-in.
  ///
  /// In en, this message translates to:
  /// **'Already have an account?'**
  String get haveAccount;

  /// Link that goes back to sign-in.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get signInLink;

  /// Above the buyer, seller and supplier choices.
  ///
  /// In en, this message translates to:
  /// **'What best describes you?'**
  String get accountTypeQuestion;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Buyer'**
  String get accountBuyer;

  /// One line explaining the buyer account.
  ///
  /// In en, this message translates to:
  /// **'I want to buy produce'**
  String get accountBuyerHint;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Seller'**
  String get accountSeller;

  /// One line explaining the seller account.
  ///
  /// In en, this message translates to:
  /// **'I want to sell produce'**
  String get accountSellerHint;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Supplier'**
  String get accountSupplier;

  /// One line explaining the supplier account.
  ///
  /// In en, this message translates to:
  /// **'I grow or produce goods'**
  String get accountSupplierHint;

  /// Label of the first name field.
  ///
  /// In en, this message translates to:
  /// **'First name'**
  String get firstNameLabel;

  /// Label of the last name field.
  ///
  /// In en, this message translates to:
  /// **'Last name'**
  String get lastNameLabel;

  /// Label of the second password field.
  ///
  /// In en, this message translates to:
  /// **'Confirm password'**
  String get confirmPasswordLabel;

  /// Shown in the empty second password field.
  ///
  /// In en, this message translates to:
  /// **'Confirm your password'**
  String get confirmPasswordHint;

  /// Followed by the Privacy Policy link, next to a checkbox.
  ///
  /// In en, this message translates to:
  /// **'I agree to the'**
  String get agreeTo;

  /// Name of the policy, used as a link.
  ///
  /// In en, this message translates to:
  /// **'Privacy Policy'**
  String get privacyPolicy;

  /// Shown when the link is tapped, until the policy is written.
  ///
  /// In en, this message translates to:
  /// **'The Privacy Policy page isn\'t available yet.'**
  String get privacyUnavailable;

  /// No account type was chosen.
  ///
  /// In en, this message translates to:
  /// **'Choose whether you are a buyer, seller or supplier.'**
  String get chooseAccountType;

  /// The checkbox wasn't ticked.
  ///
  /// In en, this message translates to:
  /// **'Please agree to the Privacy Policy.'**
  String get agreeRequired;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Home'**
  String get navHome;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Market'**
  String get navMarket;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'My produce'**
  String get navProduce;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'Demands'**
  String get navDemands;

  /// Tab, More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Orders'**
  String get navOrders;

  /// Tab, More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My stocks'**
  String get navStocks;

  /// Tab and screen title.
  ///
  /// In en, this message translates to:
  /// **'More'**
  String get navMore;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My requests'**
  String get navRequests;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'My offers'**
  String get navOffers;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Locations'**
  String get navLocations;

  /// More row and screen title.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get navProfile;

  /// Title of the sign-out confirmation.
  ///
  /// In en, this message translates to:
  /// **'Sign out?'**
  String get signOutTitle;

  /// What signing out means.
  ///
  /// In en, this message translates to:
  /// **'You\'ll need your email and password to sign in again.'**
  String get signOutFact;

  /// Shown to administrators instead of the app.
  ///
  /// In en, this message translates to:
  /// **'Admin work is done on the web portal.'**
  String get adminUsePortal;

  /// Label on the profile screen.
  ///
  /// In en, this message translates to:
  /// **'Account type'**
  String get accountType;

  /// Account type.
  ///
  /// In en, this message translates to:
  /// **'Admin'**
  String get accountAdmin;

  /// Button that saves the profile.
  ///
  /// In en, this message translates to:
  /// **'Save changes'**
  String get saveChanges;

  /// Message after saving.
  ///
  /// In en, this message translates to:
  /// **'Profile saved'**
  String get profileSaved;

  /// Under the label of the current password field on the profile.
  ///
  /// In en, this message translates to:
  /// **'Needed to change your email.'**
  String get emailChangeNeedsPassword;

  /// Button and screen title.
  ///
  /// In en, this message translates to:
  /// **'Change password'**
  String get changePassword;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'Current password'**
  String get currentPasswordLabel;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get newPasswordLabel;

  /// Label.
  ///
  /// In en, this message translates to:
  /// **'Confirm new password'**
  String get confirmNewPasswordLabel;

  /// Shown in the empty new password field.
  ///
  /// In en, this message translates to:
  /// **'At least 8 characters'**
  String get newPasswordHint;

  /// Message after changing the password.
  ///
  /// In en, this message translates to:
  /// **'Password changed. Your other devices are signed out.'**
  String get passwordChanged;

  /// A screen that is still to be built. {name} is its title.
  ///
  /// In en, this message translates to:
  /// **'{name} isn\'t in the app yet. Use the web portal for now.'**
  String notInAppYet({required String name});
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
