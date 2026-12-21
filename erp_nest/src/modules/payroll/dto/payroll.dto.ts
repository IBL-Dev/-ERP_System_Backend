import { EmployeeDateFilterDto } from '../../../common/dto/list-filters.dto.js';

/** ?employeeId=&from=&to= (from/to select the payroll periods that overlap). */
export class PayrollQueryDto extends EmployeeDateFilterDto {}
