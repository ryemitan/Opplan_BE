import { ECRRGlSubheadVersionFunction } from '@common/enums/crr-subcategory-version-function.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';
import { canonFunction, CRR_DECIMAL_RE, CRR_PERIOD_RE } from './utils';
import { ECrrSupportedCurrencies } from '@modules/crr/constants/crr-supported-currencies.enum';

export class uploadCRRGlSubheadVersionViaCsvDto {
  @ApiProperty({
    example: 'Record 1',
    description: 'Record_ID',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  'Record_ID'?: string;

  @ApiProperty({
    example: 'STPD',
    description: 'Function',
    enum: ECRRGlSubheadVersionFunction,
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => canonFunction(value))
  @IsEnum(ECRRGlSubheadVersionFunction)
  'Function': ECRRGlSubheadVersionFunction;

  @ApiProperty({
    example: 'Solid Import Department',
    description: 'Department',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Department': string;

  @ApiProperty({
    example: 'Office Supplies',
    description: 'Cost Domain',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Cost_Domain': string;

  @ApiProperty({
    example: 'Stationery',
    description: 'Cost Subcategory',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Cost_Subcategory': string;

  @ApiProperty({
    example: 'Laptop Batteries',
    description: 'Cost Item Name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Cost_Item_Name': string;

  @ApiProperty({
    example: 'Tech Supplies Co.',
    description: 'Vendor Name',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Vendor_Name': string;

  @ApiProperty({
    example: '500000',
    description: 'GL Account',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  'GL_Account': string;

  @ApiProperty({
    example: '600123',
    description: 'Cost Center',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  'Cost_Center': string;

  @ApiProperty({
    example: '2023-08-01',
    description: 'Period (YYYY-MM-DD)',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @Matches(CRR_PERIOD_RE, {
    message: 'Period must be in YYYY-MM or YYYY-MM-DD format',
  })
  'Period': string;

  @ApiProperty({
    example: '1500.75',
    description: 'Amount',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @Matches(CRR_DECIMAL_RE, { message: 'Amount must be a decimal number' })
  'Amount': string;

  @ApiProperty({
    example: 'USD',
    description: 'Supported Currency ISO 4217 Codes: USD',
    enum: ECrrSupportedCurrencies,
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) =>
    String(value ?? '')
      .trim()
      .toUpperCase(),
  )
  @IsEnum(ECrrSupportedCurrencies, {
    message: 'Unsupported currency code. Only USD is allowed.',
  })
  'Currency': ECrrSupportedCurrencies;

  @ApiProperty({
    example: '15',
    description: 'Quantity',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @Matches(CRR_DECIMAL_RE, { message: 'Quantity must be a decimal number' })
  'Quantity': string;

  @ApiProperty({
    example: '100.05',
    description: 'Unit Cost',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @Matches(CRR_DECIMAL_RE, { message: 'Unit Cost must be a decimal number' })
  'Unit_Cost': string;

  @ApiProperty({
    example: '2000.00',
    description: 'Budget Amount',
    required: true,
  })
  @IsNotEmpty()
  @Transform(({ value }) => String(value).trim())
  @Matches(CRR_DECIMAL_RE, {
    message: 'Budget Amount must be a decimal number',
  })
  'Budget_Amount': string;

  @ApiProperty({
    example: 'Under Budget',
    description: 'Variance',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Variance': string;

  @ApiProperty({
    example: 'SAP',
    description: 'Source System',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Source_System': string;

  @ApiProperty({
    example: 'PO123456',
    description: 'Upload Batch ID (will be ignored)',
    required: true,
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => String(value ?? '').trim())
  'Upload_Batch_ID'?: string; // ignored

  @ApiProperty({
    example: 'PO123456',
    description: 'PO Number',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'PO_Number': string;

  @ApiProperty({
    example: 'ASSET7890',
    description: 'Asset ID',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Asset_ID': string;

  @ApiProperty({
    example: 'SKU12345',
    description: 'License SKU',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'License_SKU': string;

  @ApiProperty({
    example: 'PROJ001',
    description: 'Project ID',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Project_ID': string;

  @ApiProperty({
    example: 'Initial budget allocation for Q3',
    description: 'Notes',
    required: true,
  })
  @IsNotEmpty()
  @IsString()
  @Transform(({ value }) => String(value).trim())
  'Notes': string;
}
