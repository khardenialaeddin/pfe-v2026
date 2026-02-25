export class Affectation {
  idProject: string;
  idEmp: string


    constructor(idProject: string,
        idEmp: string,
        ) {
        this.idProject = idProject;
        this.idEmp = idEmp;
    }

    equals(other: Affectation): boolean {
        if (!(other instanceof Affectation)) {
            return false;
        }
        return this.idProject === other.idProject && this.idEmp === other.idEmp;
    }


}